import "server-only";
import { and, eq } from "drizzle-orm";
import { db, blocos, documentos } from "@/db";
import { abrirAcesso, apagarArquivo, guardarBloco, lerArquivo, novoCodigoAcesso, type Acesso } from "./cofre";
import { abrirComCodigo } from "./documentos";
import { ErroPublico } from "./erro";

/**
 * Convite: link (ou QR code) para desenhar a assinatura em outro aparelho, uma única vez.
 * O código do link não é o código de acesso do documento. Ele só decifra o bloco "convite-chave", onde o código de
 * acesso está guardado; apagar esse bloco invalida o link. Uma cópia do próprio código do link fica em "convite",
 * cifrada com a chave do documento, para quem enviou poder vê-lo de novo.
 */
const CHAVE = "convite-chave";
const indisponivel = () => new ErroPublico("Este link não está mais disponível. Ele pode já ter sido usado, cancelado ou vencido. Peça um novo a quem enviou.", 404);

export async function criarConvite(acesso: Acesso, codigoAcesso: string) {
  const codigo = novoCodigoAcesso();
  await guardarBloco(abrirAcesso(acesso.id, codigo), CHAVE, 0, Buffer.from(codigoAcesso));
  await guardarBloco(acesso, "convite", 0, Buffer.from(codigo));
  return codigo;
}

export async function cancelarConvite(id: string) {
  await apagarArquivo(id, CHAVE);
  await apagarArquivo(id, "convite");
}

/** Abre o documento com o código do link. Quem usa isto só deve oferecer leitura da prévia e envio da assinatura. */
export async function abrirConvite(id: string, codigo: string | null) {
  if (!/^[\w-]{22}$/.test(id) || !codigo || !/^[\w-]{43}$/.test(codigo)) throw indisponivel();
  // Código errado não decifra o bloco.
  const chave = await lerArquivo(abrirAcesso(id, codigo), CHAVE).catch(() => null);
  const aberto = chave && (await abrirComCodigo(id, chave.toString("utf8")));
  if (!aberto || aberto.doc.status !== "pronto") throw indisponivel();
  return aberto;
}

/** Guarda a assinatura e encerra o link. Entre dois envios simultâneos, só o primeiro vale. */
export async function assinarPorConvite(acesso: Acesso, png: Buffer) {
  const { id } = acesso;
  const [chave] = await db.delete(blocos).where(and(eq(blocos.documentoId, id), eq(blocos.conjunto, CHAVE))).returning();
  if (!chave) throw indisponivel();
  try {
    await guardarBloco(acesso, "assinatura", 0, png);
    await db.update(documentos).set({ temAssinatura: true }).where(eq(documentos.id, id));
  } catch (e) {
    await db.insert(blocos).values(chave).onConflictDoNothing(); // a pessoa pode tentar de novo
    throw e;
  }
  // Por último: é o sumiço deste bloco que avisa a tela de quem enviou.
  await apagarArquivo(id, "convite");
}
