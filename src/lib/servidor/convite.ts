import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, blocos } from "@/db";
import { existe, gravacao, guardarConvite, lerPessoas } from "./assinantes";
import { abrirAcesso, hash, lerArquivo, novoCodigoAcesso, type Acesso } from "./cofre";
import { abrirComCodigo } from "./documentos";
import { ErroPublico } from "./erro";

/**
 * Convite: link (ou QR code) para uma pessoa assinar em outro aparelho, uma única vez.
 * O código do link não é o código de acesso do documento. Ele só decifra o bloco "convite-chave-<cid>", onde o código
 * de acesso está guardado; apagar esse bloco invalida o link. Uma cópia do próprio código do link fica em
 * "convite-<cid>", cifrada com a chave do documento, para quem enviou poder vê-lo de novo.
 */
const indisponivel = () => new ErroPublico("Este link não está mais disponível. Ele pode já ter sido usado, cancelado ou vencido. Peça um novo a quem enviou.", 404);
const cidDe = (codigo: string) => hash(codigo).slice(0, 16);

export async function criarConvite(acesso: Acesso, codigoAcesso: string, nome = "") {
  const codigo = novoCodigoAcesso();
  await guardarConvite(acesso, abrirAcesso(acesso.id, codigo), cidDe(codigo), { codigo, nome, em: Date.now() }, codigoAcesso);
  return codigo;
}

export async function cancelarConvite(id: string, cid: string) {
  await db.delete(blocos).where(and(eq(blocos.documentoId, id), inArray(blocos.conjunto, [`convite-chave-${cid}`, `convite-${cid}`])));
}

/** Abre o documento com o código do link. Quem usa isto só deve oferecer leitura da prévia e envio da assinatura. */
export async function abrirConvite(id: string, codigo: string | null) {
  if (!/^[\w-]{22}$/.test(id) || !codigo || !/^[\w-]{43}$/.test(codigo)) throw indisponivel();
  const cid = cidDe(codigo);
  const chave = await lerArquivo(abrirAcesso(id, codigo), `convite-chave-${cid}`).catch(() => null);
  const aberto = chave && (await abrirComCodigo(id, chave.toString("utf8")));
  if (!aberto || aberto.doc.status !== "pronto") throw indisponivel();
  // Sem o código de acesso: ele nunca sai para a pessoa convidada.
  return { doc: aberto.doc, acesso: aberto.acesso, cid };
}

/** Nome que quem enviou sugeriu ao criar o link ("" quando não informou). */
export const nomeSugerido = async (acesso: Acesso, cid: string) =>
  (await lerPessoas(acesso)).convites.find((c) => c.id === cid)?.nome ?? "";

/**
 * Guarda a assinatura e encerra o link no mesmo `batch`. Entre dois envios simultâneos, só o primeiro ainda encontra a
 * chave do convite; se algo falhar, nada é gravado e a pessoa pode tentar de novo.
 */
export async function assinarPorConvite(acesso: Acesso, cid: string, png: Uint8Array, nome: string) {
  const { id } = acesso;
  const [r] = await db.batch([
    ...gravacao(acesso, png, nome, "link", existe(id, `convite-chave-${cid}`)),
    // Por último: é o sumiço do convite que avisa a tela de quem enviou.
    db.delete(blocos).where(and(eq(blocos.documentoId, id), inArray(blocos.conjunto, [`convite-chave-${cid}`, `convite-${cid}`]))),
  ]);
  if (!r.rowsAffected) throw indisponivel();
}
