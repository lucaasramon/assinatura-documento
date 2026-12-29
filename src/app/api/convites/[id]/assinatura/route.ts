import { abrirConvite, assinarPorConvite } from "@/lib/servidor/convite";
import { lerAssinatura } from "@/lib/servidor/assinatura";
import { limitar, responder, rota } from "@/lib/servidor/http";

export const PUT = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "desenhar", 120);
  const { acesso } = await abrirConvite(id, req.headers.get("x-convite"));
  await assinarPorConvite(acesso, await lerAssinatura(req));
  return responder({ ok: true });
});
