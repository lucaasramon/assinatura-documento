import { lerArquivo } from "@/lib/servidor/cofre";
import { abrirPago, abrirPronto } from "@/lib/servidor/documentos";
import { ErroPublico, responderPdf, rota } from "@/lib/servidor/http";

export const maxDuration = 60;

/** ?versao=base mostra a prévia sem assinatura; ?versao=assinado exige pagamento confirmado. */
export const GET = rota<{ id: string }>(async (req, { id }) => {
  const assinado = new URL(req.url).searchParams.get("versao") === "assinado";
  const { doc, acesso } = await (assinado ? abrirPago : abrirPronto)(id);
  const conjunto = assinado ? doc.assinadoRef : "base";
  const pdf = conjunto && (await lerArquivo(acesso, conjunto));
  if (!pdf) throw new ErroPublico("Arquivo ainda não disponível.", 404);
  const nome = `${(await lerArquivo(acesso, "nome"))?.toString("utf8") ?? "documento"}${assinado ? "-assinado" : ""}.pdf`;
  return responderPdf(pdf, nome);
});
