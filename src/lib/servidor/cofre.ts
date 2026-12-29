import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, blocos } from "@/db";
import { LIMITES } from "@/lib/site";
import { ErroPublico } from "./erro";

/**
 * Cofre dos arquivos. Cada documento tem a própria chave AES-256-GCM, derivada de duas metades: o segredo do
 * servidor e o código de acesso que só existe no cookie de quem enviou. O banco guarda apenas o hash desse
 * código, então uma cópia do banco, mesmo junto com as variáveis do servidor, não abre documento nenhum.
 */
export interface Acesso { id: string; chave: Buffer }

export const novoId = () => randomBytes(16).toString("base64url");
export const novoCodigoAcesso = () => randomBytes(32).toString("base64url");
export const hash = (v: string) => createHash("sha256").update(v).digest("hex");

function segredo() {
  const s = process.env.ARQUIVOS_SEGREDO ?? "";
  if (s.length < 32) throw new Error("Defina ARQUIVOS_SEGREDO com pelo menos 32 caracteres.");
  return s;
}

/** Transforma um dado (ex.: IP) em um identificador que não permite voltar ao original. */
export const anonimizar = (v: string) => createHmac("sha256", segredo()).update(v).digest("base64url").slice(0, 22);

export function iguais(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function abrirAcesso(id: string, codigo: string): Acesso {
  return { id, chave: Buffer.from(hkdfSync("sha256", segredo(), codigo, `documento:${id}`, 32)) };
}

const contexto = (a: Acesso, conjunto: string, indice: number) => Buffer.from(`${a.id}|${conjunto}|${indice}`);

export function cifrar(a: Acesso, conjunto: string, indice: number, dados: Uint8Array) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", a.chave, iv);
  c.setAAD(contexto(a, conjunto, indice));
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]);
}

export function decifrar(a: Acesso, conjunto: string, indice: number, dados: Uint8Array) {
  const b = Buffer.from(dados);
  const d = createDecipheriv("aes-256-gcm", a.chave, b.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(contexto(a, conjunto, indice));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}

/**
 * O status é conferido na própria gravação: entre abrir o documento e chegar aqui, ele pode ter sido apagado ou concluído,
 * e um bloco gravado depois disso ficaria para trás.
 */
export async function guardarBloco(a: Acesso, conjunto: string, indice: number, dados: Uint8Array, soEnviando = false) {
  const status = soEnviando ? sql`status = 'enviando'` : sql`status <> 'apagado'`;
  const r = await db.run(sql`insert into blocos (documento_id, conjunto, indice, dados)
    select ${a.id}, ${conjunto}, ${indice}, ${cifrar(a, conjunto, indice, dados)} where exists (select 1 from documentos where id = ${a.id} and ${status})
    on conflict (documento_id, conjunto, indice) do update set dados = excluded.dados`);
  if (!r.rowsAffected) throw new ErroPublico("Este envio já foi concluído ou o documento foi apagado.", 409);
}

export async function guardarArquivo(a: Acesso, conjunto: string, dados: Uint8Array) {
  for (let i = 0; i * LIMITES.parteBytes < dados.length; i++)
    await guardarBloco(a, conjunto, i, dados.subarray(i * LIMITES.parteBytes, (i + 1) * LIMITES.parteBytes));
}

/** Lê os blocos em ordem e falha se faltar algum. Lê um por vez para não estourar o limite de resposta do banco. */
export async function lerArquivo(a: Acesso, conjunto: string) {
  const lista = await db
    .select({ indice: blocos.indice })
    .from(blocos)
    .where(and(eq(blocos.documentoId, a.id), eq(blocos.conjunto, conjunto)))
    .orderBy(asc(blocos.indice));
  if (!lista.length || lista.some((b, i) => b.indice !== i)) return null;
  const partes: Buffer[] = [];
  for (const { indice } of lista) {
    const [b] = await db
      .select({ dados: blocos.dados })
      .from(blocos)
      .where(and(eq(blocos.documentoId, a.id), eq(blocos.conjunto, conjunto), eq(blocos.indice, indice)));
    if (!b) return null;
    partes.push(decifrar(a, conjunto, indice, b.dados));
  }
  return Buffer.concat(partes);
}

export async function apagarArquivo(id: string, conjunto?: string) {
  await db.delete(blocos).where(and(eq(blocos.documentoId, id), conjunto ? eq(blocos.conjunto, conjunto) : undefined));
}
