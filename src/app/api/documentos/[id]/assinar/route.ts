import { randomBytes } from "node:crypto";
import { z } from "zod";
import { LIMITES } from "@/lib/site";
import { lerImagem, lerPessoas, trocarAssinado } from "@/lib/servidor/assinantes";
import { apagarArquivo, guardarArquivo, lerArquivo } from "@/lib/servidor/cofre";
import { abrirPago } from "@/lib/servidor/documentos";
import { ErroPublico, lerJson, limitar, responder, rota } from "@/lib/servidor/http";
import { aplicarAssinatura } from "@/lib/servidor/inspecao";

export const maxDuration = 60;

const Entrada = z.object({
  posicoes: z.array(z.object({
    assinatura: z.string().max(64),
    pagina: z.number().int().min(0).max(LIMITES.paginas - 1),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    largura: z.number().min(0.02).max(1),
  })).min(1).max(LIMITES.posicoes),
  registro: z.boolean(),
});

export const POST = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "assinar", 60);
  const { doc, acesso } = await abrirPago(id);
  const r = Entrada.safeParse(await lerJson(req, 64 * 1024));
  if (!r.success) throw new ErroPublico("Coloque a assinatura em pelo menos um lugar do documento.");
  const { posicoes, registro } = r.data;
  const [base, nome, { assinaturas }] = await Promise.all([lerArquivo(acesso, "base"), lerArquivo(acesso, "nome"), lerPessoas(acesso)]);
  if (!base) throw new ErroPublico("Arquivo ainda não disponível.", 404);
  const pedidas = new Set(posicoes.map((p) => p.assinatura));
  const usadas = assinaturas.filter((a) => pedidas.has(a.id));
  const imagens = new Map<string, Uint8Array>();
  for (const { id: aid } of usadas) {
    const png = await lerImagem(acesso, aid);
    if (png) imagens.set(aid, png);
  }
  // Recusa com 400 as posições de uma assinatura que não está em `imagens`.
  const pdf = await aplicarAssinatura(base, imagens, posicoes, registro ? { nome: nome?.toString("utf8") ?? "documento", assinantes: usadas } : undefined);
  // Grava em um conjunto novo e só então troca: um pedido simultâneo nunca mistura dois arquivos.
  const ref = `assinado-${randomBytes(6).toString("hex")}`;
  await guardarArquivo(acesso, ref, pdf);
  if (!(await trocarAssinado(id, ref, usadas.map((a) => a.id)))) {
    await apagarArquivo(id, ref);
    throw new ErroPublico("Uma das assinaturas foi apagada agora há pouco. Atualize a página e confira.", 409);
  }
  if (doc.assinadoRef) await apagarArquivo(id, doc.assinadoRef);
  return responder({ ok: true });
});
