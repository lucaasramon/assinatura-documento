import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { deflateSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { aplicarAssinatura, inspecionar } from "../src/lib/servidor/inspecao";

process.env.ARQUIVOS_SEGREDO = "segredo-somente-para-os-testes-0123456789";
process.env.DATABASE_URL = `file:${path.join(fs.mkdtempSync(path.join(os.tmpdir(), "seguranca-")), "teste.db").replaceAll("\\", "/")}`;

async function carregar() {
  const [banco, cofre, docs, pessoas] = await Promise.all([
    import("../src/db"), import("../src/lib/servidor/cofre"), import("../src/lib/servidor/documentos"), import("../src/lib/servidor/assinantes"),
  ]);
  return { ...banco, ...cofre, ...docs, ...pessoas };
}
let m: Awaited<ReturnType<typeof carregar>>;
before(async () => {
  m = await carregar();
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  await migrate(m.db, { migrationsFolder: "drizzle" });
});

async function novo(status: "enviando" | "pronto" = "pronto", prazo = 3_600_000) {
  const id = m.novoId(), codigo = m.novoCodigoAcesso();
  await m.db.insert(m.documentos).values({ id, acessoHash: m.hash(codigo), tipo: "pdf", tamanho: 100, status, expiraEm: new Date(Date.now() + prazo) });
  return { id, acesso: m.abrirAcesso(id, codigo) };
}
const blocosDe = async (id: string) => (await m.db.select({ c: m.blocos.conjunto }).from(m.blocos).where(eq(m.blocos.documentoId, id))).map((b) => b.c);

test("bomba de descompressão é recusada, escrita como for", async () => {
  const cheio = deflateSync(Buffer.alloc(80 * 1048576, 32), { level: 9 });
  const campos = `/N 1 /First 4 /Filter /FlateDecode /Length ${cheio.length} >>`;
  for (const inicio of [`<< /Type /ObjStm ${campos}\nstream\n`, `<< /Type /ObjStm ${campos}\nstream`, `<< /Type /ObjStm ${campos}\nstream \r\n`, `<< /Type /ObjStm %stream\n ${campos}\nstream\n`]) {
    const b = Buffer.concat([Buffer.from(`%PDF-1.7\n1 0 obj\n${inicio}`), cheio, Buffer.from("\nendstream\nendobj\n2 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 2 0 R >>\n%%EOF")]);
    const t = Date.now();
    await assert.rejects(inspecionar(b, "pdf"), /suspeita/);
    assert.ok(Date.now() - t < 5000, `demorou ${Date.now() - t} ms`);
  }
});

test("anotações repetidas em várias páginas não prendem o servidor", async () => {
  const d = await PDFDocument.create();
  const f = d.context.register(d.context.stream("", { BBox: [0, 0, 1, 1] }));
  const a = d.context.register(d.context.obj({ Type: "Annot", Subtype: "Stamp", Rect: [0, 0, 9, 9], AP: { N: f } }));
  const lista = d.context.register(d.context.obj(Array(20_000).fill(a)));
  for (let i = 0; i < 5; i++) d.addPage().node.set(PDFName.of("Annots"), lista);
  const t = Date.now();
  await assert.rejects(inspecionar(Buffer.from(await d.save()), "pdf"), /suspeita/);
  assert.ok(Date.now() - t < 5000, `demorou ${Date.now() - t} ms`);
});

test("PDF comum com blocos compactados e formulário continua aceito, inclusive vários ao mesmo tempo", async () => {
  const d = await PDFDocument.create();
  const fonte = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 40; i++) d.addPage().drawText(`Cláusula ${i} `.repeat(20), { x: 20, y: 700, size: 8, font: fonte });
  const campo = d.getForm().createTextField("nome");
  campo.setText("Maria");
  campo.addToPage(d.getPage(0), { x: 50, y: 500, width: 200, height: 20 });
  const b = Buffer.from(await d.save({ useObjectStreams: true }));
  for (const r of await Promise.all([1, 2, 3, 4].map(() => inspecionar(b, "pdf")))) {
    assert.equal(r.paginas, 40);
    assert.deepEqual(r.avisos, []);
  }
});

test("PDF com senha recebe a mensagem de senha", async () => {
  const d = await PDFDocument.create();
  d.addPage();
  d.context.trailerInfo.Encrypt = d.context.register(d.context.obj({ Filter: "Standard", V: 1, R: 2 }));
  await assert.rejects(inspecionar(Buffer.from(await d.save({ useObjectStreams: false })), "pdf"), /protegido por senha/);
});

test("página com medidas ausentes ou invertidas pode ser assinada", async () => {
  const png = await sharp({ create: { width: 200, height: 100, channels: 4, background: "#000" } }).png().toBuffer();
  for (const medida of [null, [595, 842, 0, 0]]) {
    const d = await PDFDocument.create();
    const p = d.addPage([595, 842]);
    if (medida) p.node.set(PDFName.of("MediaBox"), d.context.obj(medida));
    else p.node.delete(PDFName.of("MediaBox"));
    const { pdf } = await inspecionar(Buffer.from(await d.save()), "pdf");
    const { width, height } = (await PDFDocument.load(pdf)).getPage(0).getSize();
    assert.ok(width > 0 && height > 0);
    await aplicarAssinatura(pdf, new Map([["a", png]]), [{ assinatura: "a", pagina: 0, x: 0.1, y: 0.1, largura: 0.2 }]);
  }
});

test("parte atrasada não é gravada depois do envio concluído nem em documento apagado", async () => {
  const { id, acesso } = await novo("enviando");
  await m.guardarBloco(acesso, "recebido", 0, Buffer.from("a"), true);
  await m.db.update(m.documentos).set({ status: "pronto" }).where(eq(m.documentos.id, id));
  await assert.rejects(m.guardarBloco(acesso, "recebido", 1, Buffer.from("b"), true), /já foi concluído/);
  await m.apagarDocumento(id);
  await assert.rejects(m.guardarBloco(acesso, "base", 0, Buffer.from("c")), /apagado/);
  assert.deepEqual(await blocosDe(id), []);
});

test("a limpeza recolhe sobras de documentos apagados e não toca nos outros", async () => {
  const apagado = await novo(), vivo = await novo(), enviando = await novo("enviando"), vencido = await novo("pronto", -1000);
  for (const x of [apagado, vivo, enviando, vencido]) await m.guardarBloco(x.acesso, "base", 0, Buffer.from("x"));
  await m.db.update(m.documentos).set({ status: "apagado" }).where(eq(m.documentos.id, apagado.id));
  assert.equal(await m.limparSobras(), 1);
  await m.limparVencidos();
  assert.deepEqual(await Promise.all([apagado, vivo, enviando, vencido].map((x) => blocosDe(x.id))), [[], ["base"], ["base"], []]);
});

test("dois pedidos de assinar ao mesmo tempo não deixam PDF sobrando", async () => {
  const { id, acesso } = await novo();
  await m.guardarBloco(acesso, "assinado-1", 0, Buffer.from("1"));
  assert.equal(await m.trocarAssinado(id, "assinado-1", [], null), true);
  await m.guardarBloco(acesso, "assinado-2", 0, Buffer.from("2"));
  assert.equal(await m.trocarAssinado(id, "assinado-2", [], null), false);
  assert.equal(await m.trocarAssinado(id, "assinado-2", [], "assinado-1"), true);
  assert.deepEqual(await blocosDe(id), ["assinado-2"]);
});
