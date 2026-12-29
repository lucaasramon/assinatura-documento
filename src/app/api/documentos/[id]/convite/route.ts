import { cancelarConvite, criarConvite } from "@/lib/servidor/convite";
import { abrirPronto, estadoDe } from "@/lib/servidor/documentos";
import { limitar, responder, rota } from "@/lib/servidor/http";

/** Cria o link para assinar em outro aparelho. Um link anterior deixa de funcionar. */
export const POST = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "convidar", 60);
  const { acesso, codigo } = await abrirPronto(id);
  await criarConvite(acesso, codigo);
  return responder(await estadoDe(id), 201);
});

export const DELETE = rota<{ id: string }>(async (_, { id }) => {
  await abrirPronto(id);
  await cancelarConvite(id);
  return responder(await estadoDe(id));
});
