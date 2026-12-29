import { conferirId } from "@/lib/servidor/assinantes";
import { cancelarConvite } from "@/lib/servidor/convite";
import { abrirPronto, estadoDe } from "@/lib/servidor/documentos";
import { responder, rota } from "@/lib/servidor/http";

export const DELETE = rota<{ id: string; cid: string }>(async (_, { id, cid }) => {
  await abrirPronto(id);
  await cancelarConvite(id, conferirId(cid));
  return responder(await estadoDe(id));
});
