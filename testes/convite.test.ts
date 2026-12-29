import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { eq, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import type { Estado } from "../src/lib/tipos";

process.env.ARQUIVOS_SEGREDO = "segredo-somente-para-os-testes-0123456789";
process.env.DATABASE_URL = `file:${path.join(fs.mkdtempSync(path.join(os.tmpdir(), "convite-")), "teste.db").replaceAll("\\", "/")}`;

/** Faz o papel do navegador de quem enviou: o cookie de cada documento. */
const cookies = new Map<string, string>();

async function carregar() {
  // As rotas leem o cookie por next/headers, que só funciona dentro do servidor do Next.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("next/headers").cookies = async () => ({ get: (n: string) => (cookies.has(n) ? { value: cookies.get(n) } : undefined) });
  const [banco, cofre, convite, docs, pessoas] = await Promise.all([
    import("../src/db"), import("../src/lib/servidor/cofre"), import("../src/lib/servidor/convite"), import("../src/lib/servidor/documentos"),
    import("../src/lib/servidor/assinantes"),
  ]);
  return { ...banco, ...cofre, ...convite, ...docs, ...pessoas };
}
let m: Awaited<ReturnType<typeof carregar>>;
let png: Buffer, base: Buffer;
before(async () => {
  m = await carregar();
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  await migrate(m.db, { migrationsFolder: "drizzle" });
  png = await sharp({ create: { width: 200, height: 80, channels: 4, background: "#000" } }).png().toBuffer();
  const d = await PDFDocument.create();
  d.addPage();
  base = Buffer.from(await d.save());
});

async function novo(prazo = 3_600_000) {
  const id = m.novoId(), codigo = m.novoCodigoAcesso();
  await m.db.insert(m.documentos).values({ id, acessoHash: m.hash(codigo), tipo: "pdf", tamanho: 100, status: "pronto", paginas: 1, expiraEm: new Date(Date.now() + prazo) });
  const acesso = m.abrirAcesso(id, codigo);
  await m.guardarBloco(acesso, "base", 0, base);
  await m.guardarBloco(acesso, "nome", 0, Buffer.from("Contrato"));
  cookies.set(m.nomeCookie(id), codigo);
  return { id, codigo, acesso };
}
const recusa = (p: Promise<unknown>) => assert.rejects(p, /não está mais disponível/);
const docDe = async (id: string) => (await m.db.select().from(m.documentos).where(eq(m.documentos.id, id)))[0];
const conjuntos = async (id: string) => (await m.db.select().from(m.blocos).where(eq(m.blocos.documentoId, id))).map((b) => b.conjunto);

type Manipulador = (req: Request, ctx: { params: Promise<never> }) => Promise<Response>;
async function chamar(modulo: Promise<object>, metodo: string, params: object, init: { corpo?: unknown; headers?: Record<string, string> } = {}) {
  const rota = (await modulo as Record<string, Manipulador>)[metodo];
  const body = init.corpo === undefined ? undefined : Buffer.isBuffer(init.corpo) ? new Uint8Array(init.corpo) : JSON.stringify(init.corpo);
  const r = await rota(new Request("http://localhost/api/teste", { method: metodo, body, headers: init.headers }), { params: Promise.resolve(params) as Promise<never> });
  const dados = r.headers.get("content-type")?.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer());
  return { status: r.status, dados, headers: r.headers };
}
const D = "../src/app/api/documentos/[id]", C = "../src/app/api/convites/[id]";
const assinar = (id: string, nome: string | null, corpo: Buffer = png) =>
  chamar(import(`${D}/assinaturas/route`), "POST", { id }, { corpo, headers: nome === null ? {} : { "X-Nome": nome } });
const convidar = (id: string, nome: unknown) => chamar(import(`${D}/convites/route`), "POST", { id }, { corpo: { nome } });
const pelaPorta = (id: string, codigo: string, nome: string, corpo: Buffer = png) =>
  chamar(import(`${C}/assinatura/route`), "PUT", { id }, { corpo, headers: { "X-Convite": codigo, "X-Nome": encodeURIComponent(nome) } });

test("o link abre o documento e recebe uma única assinatura, mesmo com envios simultâneos", async () => {
  const { id, codigo, acesso } = await novo();
  const link = await m.criarConvite(acesso, codigo, "Ana Souza");
  assert.notEqual(link, codigo);
  const aberto = await m.abrirConvite(id, link);
  assert.equal(JSON.stringify(aberto).includes(codigo), false);
  assert.deepEqual(await m.lerArquivo(aberto.acesso, "base"), base);
  assert.equal(await m.nomeSugerido(aberto.acesso, aberto.cid), "Ana Souza");
  const r = await Promise.allSettled([1, 2, 3].map((n) => m.assinarPorConvite(aberto.acesso, aberto.cid, Buffer.from(`png${n}`), `Pessoa ${n}`)));
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  const { assinaturas, convites } = await m.lerPessoas(acesso);
  assert.deepEqual(convites, []);
  assert.equal(assinaturas.length, 1);
  assert.equal(assinaturas[0].origem, "link");
  assert.equal((await m.lerImagem(acesso, assinaturas[0].id))!.toString(), `png${assinaturas[0].nome.at(-1)}`);
  assert.equal((await docDe(id)).temAssinatura, true);
  await recusa(m.abrirConvite(id, link));
});

test("convites são independentes e recusam código errado, de outro documento, cancelado ou vencido", async () => {
  const a = await novo(), b = await novo(), v = await novo(-1000);
  const la = await m.criarConvite(a.acesso, a.codigo), la2 = await m.criarConvite(a.acesso, a.codigo), lb = await m.criarConvite(b.acesso, b.codigo);
  await recusa(m.abrirConvite(a.id, null));
  await recusa(m.abrirConvite(a.id, m.novoCodigoAcesso()));
  await recusa(m.abrirConvite(a.id, a.codigo));
  await recusa(m.abrirConvite(a.id, lb));
  const { cid } = await m.abrirConvite(a.id, la);
  await m.cancelarConvite(b.id, cid); // cid de outro documento não faz nada
  const usado = await m.abrirConvite(a.id, la2);
  await m.cancelarConvite(a.id, cid);
  await recusa(m.abrirConvite(a.id, la));
  await recusa(m.assinarPorConvite(a.acesso, cid, png, "Quem chegou tarde"));
  await m.assinarPorConvite(usado.acesso, usado.cid, png, "Bia Lima");
  assert.deepEqual((await m.lerPessoas(a.acesso)).assinaturas.map((x) => x.nome), ["Bia Lima"]);
  await m.abrirConvite(b.id, lb);
  await recusa(m.abrirConvite(v.id, await m.criarConvite(v.acesso, v.codigo)));
  await m.apagarDocumento(b.id);
  await recusa(m.abrirConvite(b.id, lb));
});

test("falha ao gravar não gasta o link", async () => {
  const { id, codigo, acesso } = await novo();
  const link = await m.criarConvite(acesso, codigo);
  const { cid } = await m.abrirConvite(id, link);
  await m.db.run(sql`create trigger falha before insert on blocos when new.conjunto like 'assinatura-%' begin select raise(abort, 'disco cheio'); end`);
  await assert.rejects(m.assinarPorConvite(acesso, cid, png, "Ana Souza"));
  await m.db.run(sql`drop trigger falha`);
  assert.deepEqual((await m.lerPessoas(acesso)).assinaturas, []);
  assert.equal((await docDe(id)).temAssinatura, false);
  await m.assinarPorConvite((await m.abrirConvite(id, link)).acesso, cid, png, "Ana Souza");
  assert.equal((await m.lerPessoas(acesso)).assinaturas.length, 1);
});

test("rotas: várias assinaturas com nome e horário, sem nada legível no banco", async () => {
  const { id, codigo } = await novo();
  const antes = Date.now();
  const r1 = await assinar(id, encodeURIComponent("  Ana\u202e \n  Souza "));
  assert.equal(r1.status, 201);
  const c = await convidar(id, "José Conceição");
  assert.equal(c.status, 201);
  const estado = c.dados as Estado;
  assert.deepEqual(estado.assinaturas.map((a) => [a.nome, a.origem]), [["Ana Souza", "aqui"]]);
  assert.ok(estado.assinaturas[0].em >= antes && estado.assinaturas[0].em <= Date.now());
  const [convite] = estado.convites;
  assert.deepEqual(Object.keys(convite).sort(), ["codigo", "id", "nome"]);

  const visto = await chamar(import(`${C}/route`), "GET", { id }, { headers: { "X-Convite": convite.codigo } });
  assert.deepEqual([visto.dados.nome, visto.dados.para], ["Contrato", "José Conceição"]);
  assert.equal(JSON.stringify(visto.dados).includes(codigo), false);
  const invalido = await pelaPorta(id, convite.codigo, "J");
  assert.deepEqual([invalido.status, invalido.dados.erro], [400, "Digite o nome completo de quem assina."]);
  assert.deepEqual((await pelaPorta(id, convite.codigo, "José C. Silva")).dados, { ok: true });
  assert.equal((await pelaPorta(id, convite.codigo, "De Novo")).status, 404);

  const final = (await chamar(import(`${D}/route`), "GET", { id })).dados as Estado;
  assert.deepEqual(final.assinaturas.map((a) => a.nome), ["Ana Souza", "José C. Silva"]);
  assert.deepEqual(final.convites, []);
  const cru = (await m.db.select().from(m.blocos).where(eq(m.blocos.documentoId, id))).map((b) => b.conjunto + Buffer.from(b.dados).toString("latin1")).join();
  assert.doesNotMatch(cru + JSON.stringify(await docDe(id)), /Ana|Souza|Silva|Contrato|"em"/);

  const imagem = await chamar(import(`${D}/assinaturas/[aid]/route`), "GET", { id, aid: final.assinaturas[1].id });
  assert.deepEqual([imagem.status, imagem.headers.get("content-type"), imagem.headers.get("cache-control")], [200, "image/png", "no-store"]);
});

test("rotas: nome inválido é recusado com 400, nunca 500", async () => {
  const { id } = await novo();
  for (const nome of [null, "", "%", "%E0%A4%A", "A", "%20%20", "%E2%80%AE%E2%80%8B%00", "a".repeat(81)]) {
    const r = await assinar(id, nome);
    assert.deepEqual([r.status, r.dados.erro], [400, "Digite o nome completo de quem assina."], String(nome));
  }
  assert.equal((await assinar(id, "a".repeat(80))).status, 201);
  assert.equal((await convidar(id, "")).status, 201);
  for (const nome of ["A", "a".repeat(81), 5, undefined]) assert.equal((await convidar(id, nome)).status, 400);
});

test("rotas: limite soma assinaturas e links, inclusive em pedidos simultâneos, e usar um link não estoura", async () => {
  const { id } = await novo();
  for (let i = 0; i < 8; i++) assert.equal((await assinar(id, `Pessoa ${i}`)).status, 201);
  const r = await Promise.all([convidar(id, "Link 1"), convidar(id, "Link 2"), assinar(id, "Pessoa 8"), assinar(id, "Pessoa 9"), convidar(id, "Link 3")]);
  assert.equal(r.filter((x) => x.status === 201).length, 2);
  assert.match(r.find((x) => x.status !== 201)!.dados.erro, /até 10 assinaturas/);
  const cheio = (await chamar(import(`${D}/route`), "GET", { id })).dados as Estado;
  assert.equal(cheio.assinaturas.length + cheio.convites.length, 10);
  for (const c of cheio.convites) assert.equal((await pelaPorta(id, c.codigo, "Convidado Final")).status, 200);
  assert.equal((await assinar(id, "Pessoa a mais")).status, 409);
  assert.equal((await conjuntos(id)).filter((c) => /^(assinatura|assinante)-/.test(c)).length, 20);
});

test("rotas: assina o PDF com várias assinaturas e apagar uma delas descarta o arquivo", async () => {
  const { id, acesso } = await novo();
  const outro = await novo();
  const pagar = () => chamar(import(`${D}/pagamento/route`), "POST", { id }, { corpo: { simular: true } });
  assert.equal((await pagar()).status, 409);
  await m.db.insert(m.pedidos).values({ codigo: "A-T", documentoId: id, email: "teste@example.com", valorCentavos: 190, status: "pago", provedor: "teste" });
  await assinar(id, "Ana Souza");
  const { assinaturas } = (await assinar(id, "Bia Lima")).dados as Estado; // assinar continua permitido depois de pago
  const alheia = ((await assinar(outro.id, "Caio Reis")).dados as Estado).assinaturas[0].id;
  const montar = (ids: string[], registro: unknown = true) => chamar(import(`${D}/assinar/route`), "POST", { id },
    { corpo: { posicoes: ids.map((assinatura) => ({ assinatura, pagina: 0, x: 0.1, y: 0.1, largura: 0.2 })), registro } });

  const errada = await montar([assinaturas[0].id, alheia]);
  assert.equal(errada.status, 409);
  assert.match(errada.dados.erro, /não existe mais/);
  assert.equal((await montar([assinaturas[0].id], null)).status, 400);
  assert.deepEqual((await montar(assinaturas.map((a) => a.id))).dados, { ok: true });
  const { assinadoRef } = await docDe(id);
  assert.equal((await PDFDocument.load((await m.lerArquivo(acesso, assinadoRef!))!)).getPageCount(), 2);
  assert.deepEqual((await montar(assinaturas.map((a) => a.id), false)).dados, { ok: true });
  assert.equal((await PDFDocument.load((await m.lerArquivo(acesso, (await docDe(id)).assinadoRef!))!)).getPageCount(), 1);

  const apagar = (aid: string) => chamar(import(`${D}/assinaturas/[aid]/route`), "DELETE", { id, aid });
  assert.equal((await apagar("base")).status, 404);
  assert.equal(((await apagar(alheia)).dados as Estado).assinado, true); // de outro documento: nada muda
  assert.equal((await m.lerPessoas(outro.acesso)).assinaturas.length, 1);
  const depois = (await apagar(assinaturas[0].id)).dados as Estado;
  assert.deepEqual([depois.assinado, depois.assinaturas.map((a) => a.nome)], [false, ["Bia Lima"]]);
  assert.equal((await docDe(id)).assinadoRef, null);
  assert.equal((await conjuntos(id)).some((c) => c.startsWith("assinado-")), false);
  assert.equal(await m.trocarAssinado(id, "assinado-x", [assinaturas[0].id], null), false);
  await apagar(assinaturas[1].id);
  assert.equal((await docDe(id)).temAssinatura, false);

  cookies.delete(m.nomeCookie(id));
  assert.equal((await assinar(id, "Sem Cookie")).status, 404);
});
