import { apagarAssinatura, conferirId, lerImagem } from "@/lib/servidor/assinantes";
import { abrirPronto, estadoDe } from "@/lib/servidor/documentos";
import { ErroPublico, responder, rota } from "@/lib/servidor/http";

type P = { id: string; aid: string };

export const GET = rota<P>(async (_, { id, aid }) => {
  const { acesso } = await abrirPronto(id);
  const png = await lerImagem(acesso, conferirId(aid));
  if (!png) throw new ErroPublico("Esta assinatura não existe mais.", 404);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
});

export const DELETE = rota<P>(async (_, { id, aid }) => {
  await abrirPronto(id);
  await apagarAssinatura(id, conferirId(aid));
  return responder(await estadoDe(id));
});
