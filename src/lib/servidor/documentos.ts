import "server-only";
import { createSocket } from "node:dgram";
import { and, eq, lt, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, documentos, limites } from "@/db";
import type { Estado } from "@/lib/tipos";
import { abrirAcesso, apagarArquivo, hash, iguais, lerArquivo } from "./cofre";
import { ErroPublico } from "./http";
import { conferirPagamentos } from "./pagamento";

export const nomeCookie = (id: string) => `doc_${id}`;
export const opcoesCookie = {
  httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 3 * 86_400,
};

/** Só quem enviou o arquivo (e tem o cookie) chega até ele. Id errado e cookie errado respondem igual. */
export async function abrirDocumento(id: string) {
  const naoExiste = new ErroPublico("Documento não encontrado neste navegador, ou o prazo dele terminou.", 404);
  if (!/^[\w-]{22}$/.test(id)) throw naoExiste;
  const codigo = (await cookies()).get(nomeCookie(id))?.value;
  if (!codigo) throw naoExiste;
  const r = await abrirComCodigo(id, codigo);
  if (!r) throw naoExiste;
  return r;
}

export async function abrirComCodigo(id: string, codigo: string) {
  const [doc] = await db.select().from(documentos).where(eq(documentos.id, id)).limit(1);
  if (!doc || !iguais(hash(codigo), doc.acessoHash) || doc.status === "apagado" || doc.expiraEm.getTime() < Date.now()) return null;
  return { doc, acesso: abrirAcesso(id, codigo), codigo };
}

/** Só em desenvolvimento: IP deste computador na rede local, para o celular abrir o link. O connect de UDP não envia nada. */
async function ipRede() {
  if (process.env.NODE_ENV === "production") return undefined;
  return new Promise<string | undefined>((pronto) => {
    const s = createSocket("udp4");
    s.once("error", () => { s.close(); pronto(undefined); });
    s.connect(53, "1.1.1.1", () => { const { address } = s.address(); s.close(); pronto(address); });
  });
}

export async function abrirPronto(id: string) {
  const r = await abrirDocumento(id);
  if (r.doc.status !== "pronto") throw new ErroPublico("O envio deste documento não foi concluído. Envie de novo.", 409);
  return r;
}

export async function abrirPago(id: string) {
  const r = await abrirPronto(id);
  if (!(await conferirPagamentos(id)).some((p) => p.status === "pago")) throw new ErroPublico("O pagamento ainda não foi confirmado.", 402);
  return r;
}

export async function estadoDe(id: string): Promise<Estado> {
  const { acesso } = await abrirPronto(id);
  const pedidos = await conferirPagamentos(id);
  // Relê depois de conferir o pagamento, que prorroga o prazo.
  const { doc } = await abrirPronto(id);
  const pago = pedidos.some((p) => p.status === "pago");
  const convite = (await lerArquivo(acesso, "convite"))?.toString("utf8");
  const aberto = pago ? undefined : pedidos.find((p) => p.status === "pendente" && p.pix && p.pix.expiraEm > Date.now());
  return {
    id,
    nome: (await lerArquivo(acesso, "nome"))?.toString("utf8") ?? "documento",
    paginas: doc.paginas ?? 0,
    avisos: doc.avisos ?? [],
    temAssinatura: doc.temAssinatura,
    pago,
    assinado: pago && !!doc.assinadoRef,
    expiraEm: doc.expiraEm.getTime(),
    convite: convite ? { codigo: convite, ipRede: await ipRede() } : null,
    pagamento: aberto ? { modo: aberto.provedor as "pix" | "teste", ...aberto.pix! } : null,
  };
}

export async function apagarDocumento(id: string) {
  await db.update(documentos).set({ status: "apagado", assinadoRef: null }).where(eq(documentos.id, id));
  await apagarArquivo(id);
}

export async function limparVencidos(max = 200) {
  const agora = new Date();
  const lista = await db.select({ id: documentos.id }).from(documentos)
    .where(and(ne(documentos.status, "apagado"), lt(documentos.expiraEm, agora))).limit(max);
  for (const { id } of lista) await apagarDocumento(id);
  await db.delete(limites).where(lt(limites.ate, agora.getTime()));
  return lista.length;
}
