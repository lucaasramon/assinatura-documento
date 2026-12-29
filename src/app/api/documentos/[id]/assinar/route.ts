import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, documentos } from "@/db";
import { LIMITES } from "@/lib/site";
import { apagarArquivo, guardarArquivo, lerArquivo } from "@/lib/servidor/cofre";
import { abrirPago } from "@/lib/servidor/documentos";
import { ErroPublico, lerJson, limitar, responder, rota } from "@/lib/servidor/http";
import { aplicarAssinatura } from "@/lib/servidor/inspecao";

export const maxDuration = 60;

const Entrada = z.object({
  posicoes: z.array(z.object({
    pagina: z.number().int().min(0).max(LIMITES.paginas - 1),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    largura: z.number().min(0.02).max(1),
  })).min(1).max(LIMITES.posicoes),
});

export const POST = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "assinar", 60);
  const { doc, acesso } = await abrirPago(id);
  const r = Entrada.safeParse(await lerJson(req));
  if (!r.success) throw new ErroPublico("Coloque a assinatura em pelo menos um lugar do documento.");
  const [base, png] = await Promise.all([lerArquivo(acesso, "base"), lerArquivo(acesso, "assinatura")]);
  if (!base || !png) throw new ErroPublico("Desenhe a assinatura antes de continuar.", 409);
  const pdf = await aplicarAssinatura(base, png, r.data.posicoes);
  // Grava em um conjunto novo e só então troca: um pedido simultâneo nunca mistura dois arquivos.
  const ref = `assinado-${randomBytes(6).toString("hex")}`;
  await guardarArquivo(acesso, ref, pdf);
  await db.update(documentos).set({ assinadoRef: ref }).where(eq(documentos.id, id));
  if (doc.assinadoRef) await apagarArquivo(id, doc.assinadoRef);
  return responder({ ok: true });
});
