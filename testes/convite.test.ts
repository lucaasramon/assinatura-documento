import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";

process.env.ARQUIVOS_SEGREDO = "segredo-somente-para-os-testes-0123456789";
process.env.DATABASE_URL = `file:${path.join(fs.mkdtempSync(path.join(os.tmpdir(), "convite-")), "teste.db").replaceAll("\\", "/")}`;

async function carregar() {
  const [banco, cofre, convite, docs] = await Promise.all([
    import("../src/db"), import("../src/lib/servidor/cofre"), import("../src/lib/servidor/convite"), import("../src/lib/servidor/documentos"),
  ]);
  return { ...banco, ...cofre, ...convite, ...docs };
}
let m: Awaited<ReturnType<typeof carregar>>;
before(async () => {
  m = await carregar();
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  await migrate(m.db, { migrationsFolder: "drizzle" });
});

async function novo(prazo = 3_600_000) {
  const id = m.novoId(), codigo = m.novoCodigoAcesso();
  await m.db.insert(m.documentos).values({ id, acessoHash: m.hash(codigo), tipo: "pdf", tamanho: 100, status: "pronto", expiraEm: new Date(Date.now() + prazo) });
  const acesso = m.abrirAcesso(id, codigo);
  await m.guardarBloco(acesso, "base", 0, Buffer.from("conteudo"));
  return { id, codigo, acesso };
}
const recusa = (p: Promise<unknown>) => assert.rejects(p, /não está mais disponível/);

test("o link abre o documento e recebe uma única assinatura", async () => {
  const { id, codigo, acesso } = await novo();
  const link = await m.criarConvite(acesso, codigo);
  assert.notEqual(link, codigo);
  const aberto = await m.abrirConvite(id, link);
  assert.equal((await m.lerArquivo(aberto.acesso, "base"))?.toString(), "conteudo");
  const r = await Promise.allSettled([1, 2].map((n) => m.assinarPorConvite(aberto.acesso, Buffer.from(`png${n}`))));
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  assert.match((await m.lerArquivo(acesso, "assinatura"))!.toString(), /^png[12]$/);
  assert.equal(await m.lerArquivo(acesso, "convite"), null);
  await recusa(m.abrirConvite(id, link));
});

test("recusa código errado, de outro documento, cancelado, substituído ou vencido", async () => {
  const a = await novo(), b = await novo(), v = await novo(-1000);
  const la = await m.criarConvite(a.acesso, a.codigo), lb = await m.criarConvite(b.acesso, b.codigo);
  await recusa(m.abrirConvite(a.id, null));
  await recusa(m.abrirConvite(a.id, m.novoCodigoAcesso()));
  await recusa(m.abrirConvite(a.id, a.codigo));
  await recusa(m.abrirConvite(a.id, lb));
  const la2 = await m.criarConvite(a.acesso, a.codigo);
  await recusa(m.abrirConvite(a.id, la));
  await m.abrirConvite(a.id, la2);
  await m.cancelarConvite(a.id);
  await recusa(m.abrirConvite(a.id, la2));
  await recusa(m.abrirConvite(v.id, await m.criarConvite(v.acesso, v.codigo)));
  await m.apagarDocumento(b.id);
  await recusa(m.abrirConvite(b.id, lb));
});
