import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, like, or, sql, type SQL } from "drizzle-orm";
import { db, blocos, documentos } from "@/db";
import { LIMITES } from "@/lib/site";
import type { Assinante, ConviteAberto } from "@/lib/tipos";
import { cifrar, decifrar, lerArquivo, type Acesso } from "./cofre";
import { ErroPublico } from "./erro";

/**
 * Pessoas de um documento, em `blocos`, tudo cifrado:
 *  - assinatura-<aid>: a imagem; assinante-<aid>: nome, horário e origem;
 *  - convite-<cid>: código do link, nome sugerido e horário; convite-chave-<cid>: o que faz o link funcionar (convite.ts).
 * Cada mudança vai em um único `batch`, que o banco aplica por inteiro ou não aplica.
 */
type Guardado<T> = Omit<T, "id"> & { em: number };

const IDENTIFICADOR = /^[0-9a-f]{16}$/;
/** Confere o id que veio na rota antes de usá-lo no nome de um conjunto de blocos. */
export function conferirId(id: string) {
  if (!IDENTIFICADOR.test(id)) throw new ErroPublico("Item não encontrado neste documento.", 404);
  return id;
}

export const existe = (id: string, conjunto: string) =>
  sql`exists (select 1 from blocos where documento_id = ${id} and conjunto = ${conjunto})`;

/** Ainda há lugar para mais uma pessoa, e o documento não foi apagado. */
const cabe = (id: string) => sql`(select count(*) from blocos where documento_id = ${id}
  and (conjunto like 'assinante-%' or conjunto like 'convite-chave-%')) < ${LIMITES.assinantes}
  and exists (select 1 from documentos where id = ${id} and status = 'pronto')`;

export const inserirSe = (a: Acesso, conjunto: string, dados: Uint8Array, condicao: SQL) =>
  db.run(sql`insert into blocos (documento_id, conjunto, indice, dados) select ${a.id}, ${conjunto}, 0, ${cifrar(a, conjunto, 0, dados)} where ${condicao}`);

export const marcarSeTemAssinatura = (id: string) =>
  db.update(documentos)
    .set({ temAssinatura: sql`exists (select 1 from blocos where documento_id = ${id} and conjunto like 'assinante-%')` })
    .where(eq(documentos.id, id));

export const semLugar = () => new ErroPublico(`Cada documento aceita até ${LIMITES.assinantes} assinaturas, contando os links em aberto. Apague uma assinatura ou cancele um link.`, 409);

/** Comandos que gravam uma assinatura nova, se a condição valer no momento da gravação. */
export function gravacao(a: Acesso, png: Uint8Array, nome: string, origem: Assinante["origem"], condicao: SQL) {
  const aid = randomBytes(8).toString("hex");
  const dados: Guardado<Assinante> = { nome, em: Date.now(), origem };
  return [
    inserirSe(a, `assinante-${aid}`, Buffer.from(JSON.stringify(dados)), condicao),
    inserirSe(a, `assinatura-${aid}`, png, existe(a.id, `assinante-${aid}`)),
    marcarSeTemAssinatura(a.id),
  ] as const;
}

export async function assinarAqui(a: Acesso, png: Uint8Array, nome: string) {
  const [r] = await db.batch(gravacao(a, png, nome, "aqui", cabe(a.id)));
  if (!r.rowsAffected) throw semLugar();
}

/** Grava os dois blocos de um convite, se houver lugar. */
export async function guardarConvite(a: Acesso, doLink: Acesso, cid: string, dados: Guardado<ConviteAberto>, codigoAcesso: string) {
  const [r] = await db.batch([
    inserirSe(a, `convite-${cid}`, Buffer.from(JSON.stringify(dados)), cabe(a.id)),
    inserirSe(doLink, `convite-chave-${cid}`, Buffer.from(codigoAcesso), existe(a.id, `convite-${cid}`)),
  ]);
  if (!r.rowsAffected) throw semLugar();
}

/** Apaga a assinatura e o PDF assinado, que ficou desatualizado. Repetir o pedido não muda nada. */
export async function apagarAssinatura(id: string, aid: string) {
  const ha = existe(id, `assinante-${aid}`);
  await db.batch([
    db.delete(blocos).where(and(eq(blocos.documentoId, id), sql`conjunto = (select assinado_ref from documentos where id = ${id})`, ha)),
    db.update(documentos).set({ assinadoRef: null }).where(and(eq(documentos.id, id), ha)),
    db.delete(blocos).where(and(eq(blocos.documentoId, id), or(eq(blocos.conjunto, `assinante-${aid}`), eq(blocos.conjunto, `assinatura-${aid}`)))),
    marcarSeTemAssinatura(id),
  ]);
}

/**
 * Troca o PDF assinado e apaga o anterior, desde que, enquanto o novo era montado, nenhuma das assinaturas usadas tenha
 * sido apagada e nenhum outro pedido tenha feito a troca antes.
 */
export async function trocarAssinado(id: string, ref: string, usadas: string[], anterior: string | null) {
  const [r] = await db.batch([
    db.update(documentos).set({ assinadoRef: ref })
      .where(and(eq(documentos.id, id), sql`assinado_ref is ${anterior}`, ...usadas.map((aid) => existe(id, `assinante-${aid}`)))).returning({ id: documentos.id }),
    db.delete(blocos).where(and(eq(blocos.documentoId, id), eq(blocos.conjunto, anterior ?? ""), sql`exists (select 1 from documentos where id = ${id} and assinado_ref = ${ref})`)),
  ]);
  return r.length > 0;
}

export const lerImagem = (a: Acesso, aid: string) => lerArquivo(a, `assinatura-${aid}`);

/** Assinaturas e links em aberto, do mais antigo ao mais novo. */
export async function lerPessoas(a: Acesso): Promise<{ assinaturas: Assinante[]; convites: ConviteAberto[] }> {
  const linhas = await db.select({ conjunto: blocos.conjunto, dados: blocos.dados }).from(blocos)
    .where(and(eq(blocos.documentoId, a.id), or(like(blocos.conjunto, "assinante-%"), like(blocos.conjunto, "convite-%"))));
  const ler = <T>(tipo: string) => linhas.flatMap(({ conjunto, dados }) => {
    const id = conjunto.slice(tipo.length);
    if (!conjunto.startsWith(tipo) || !IDENTIFICADOR.test(id)) return []; // pula os convite-chave-<cid>
    return [{ id, ...(JSON.parse(decifrar(a, conjunto, 0, dados).toString("utf8")) as Guardado<T>) }];
  }).sort((x, y) => x.em - y.em || (x.id < y.id ? -1 : 1));
  return {
    assinaturas: ler<Assinante>("assinante-").map(({ id, nome, em, origem }) => ({ id, nome, em, origem })),
    convites: ler<ConviteAberto>("convite-").map(({ id, codigo, nome }) => ({ id, codigo, nome })),
  };
}
