import { lerArquivo } from "@/lib/servidor/cofre";
import { abrirConvite } from "@/lib/servidor/convite";
import { ErroPublico, limitar, responderPdf, rota } from "@/lib/servidor/http";

export const maxDuration = 60;

/** Prévia sem assinatura, para a pessoa ler o que está assinando. */
export const GET = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "ler", 400);
  const { acesso } = await abrirConvite(id, req.headers.get("x-convite"));
  const pdf = await lerArquivo(acesso, "base");
  if (!pdf) throw new ErroPublico("Arquivo ainda não disponível.", 404);
  return responderPdf(pdf, "documento.pdf");
});
