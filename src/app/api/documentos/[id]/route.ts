import { cookies } from "next/headers";
import { abrirDocumento, apagarDocumento, estadoDe, nomeCookie } from "@/lib/servidor/documentos";
import { responder, rota } from "@/lib/servidor/http";
import { cancelarPendentes } from "@/lib/servidor/pagamento";

export const GET = rota<{ id: string }>(async (_, { id }) => responder(await estadoDe(id)));

export const DELETE = rota<{ id: string }>(async (_, { id }) => {
  await abrirDocumento(id);
  await apagarDocumento(id);
  await cancelarPendentes(id);
  (await cookies()).delete(nomeCookie(id));
  return responder({ ok: true });
});
