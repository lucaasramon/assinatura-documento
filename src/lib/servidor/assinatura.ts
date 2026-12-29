import "server-only";
import { LIMITES } from "@/lib/site";
import { ErroPublico, lerBytes } from "./http";
import { limparAssinatura } from "./inspecao";

/** Lê do pedido a imagem da assinatura, já conferida e regravada. */
export async function lerAssinatura(req: Request) {
  const png = await limparAssinatura(await lerBytes(req, LIMITES.assinaturaBytes));
  if (png.length > LIMITES.parteBytes) throw new ErroPublico("Assinatura grande demais.", 413);
  return png;
}
