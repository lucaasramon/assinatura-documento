import { eq } from "drizzle-orm";
import { db, documentos } from "@/db";
import { lerAssinatura } from "@/lib/servidor/assinatura";
import { guardarBloco, lerArquivo } from "@/lib/servidor/cofre";
import { cancelarConvite } from "@/lib/servidor/convite";
import { abrirPronto } from "@/lib/servidor/documentos";
import { ErroPublico, limitar, responder, rota } from "@/lib/servidor/http";

type P = { id: string };

export const PUT = rota<P>(async (req, { id }) => {
  await limitar(req, "desenhar", 120);
  const { acesso } = await abrirPronto(id);
  const png = await lerAssinatura(req);
  await cancelarConvite(id); // um link ainda aberto não pode trocar a assinatura feita aqui
  await guardarBloco(acesso, "assinatura", 0, png);
  await db.update(documentos).set({ temAssinatura: true }).where(eq(documentos.id, id));
  return responder({ ok: true });
});

export const GET = rota<P>(async (_, { id }) => {
  const { acesso } = await abrirPronto(id);
  const png = await lerArquivo(acesso, "assinatura");
  if (!png) throw new ErroPublico("Desenhe a assinatura primeiro.", 404);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
});
