import { assinarAqui } from "@/lib/servidor/assinantes";
import { lerAssinatura } from "@/lib/servidor/assinatura";
import { abrirPronto, estadoDe } from "@/lib/servidor/documentos";
import { limitar, responder, rota } from "@/lib/servidor/http";

/** Acrescenta uma assinatura desenhada neste navegador. */
export const POST = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "desenhar", 120);
  const { acesso } = await abrirPronto(id);
  const { nome, png } = await lerAssinatura(req);
  await assinarAqui(acesso, png, nome);
  return responder(await estadoDe(id), 201);
});
