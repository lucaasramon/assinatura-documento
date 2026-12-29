import { LIMITES } from "@/lib/site";
import { guardarBloco } from "@/lib/servidor/cofre";
import { abrirDocumento } from "@/lib/servidor/documentos";
import { ErroPublico, lerBytes, limitar, responder, rota } from "@/lib/servidor/http";

export const PUT = rota<{ id: string; n: string }>(async (req, { id, n }) => {
  await limitar(req, "partes", 1000);
  const { doc, acesso } = await abrirDocumento(id);
  if (doc.status !== "enviando") throw new ErroPublico("Este envio já foi concluído.", 409);
  const total = Math.ceil(doc.tamanho / LIMITES.parteBytes);
  const indice = /^\d{1,3}$/.test(n) ? Number(n) : -1;
  if (indice < 0 || indice >= total) throw new ErroPublico("Parte inválida.");
  const esperado = indice === total - 1 ? doc.tamanho - indice * LIMITES.parteBytes : LIMITES.parteBytes;
  const dados = await lerBytes(req, esperado);
  if (dados.length !== esperado) throw new ErroPublico("O envio foi interrompido. Tente de novo.");
  await guardarBloco(acesso, "recebido", indice, dados, true);
  return responder({ ok: true });
});
