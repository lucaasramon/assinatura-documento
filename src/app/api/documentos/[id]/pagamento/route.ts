import { z } from "zod";
import { abrirPronto, estadoDe } from "@/lib/servidor/documentos";
import { ErroPublico, lerJson, limitar, limitarGeral, responder, rota } from "@/lib/servidor/http";
import { conferirPagamentos, criarPagamento, simularPagamento } from "@/lib/servidor/pagamento";

const Entrada = z.union([
  z.object({ email: z.string().trim().toLowerCase().max(160).pipe(z.email()) }),
  z.object({ simular: z.literal(true) }),
]);

export const POST = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "pagar", 20);
  const { doc } = await abrirPronto(id);
  if (!doc.temAssinatura) throw new ErroPublico("O documento precisa de pelo menos uma assinatura antes do pagamento.", 409);
  const r = Entrada.safeParse(await lerJson(req));
  if (!r.success) throw new ErroPublico("Digite um e-mail válido.");
  await limitarGeral("pagar", 10_000); // só conta quem tem um documento assinado: pedidos falsos não esgotam o teto
  if ("simular" in r.data) await simularPagamento(id);
  else {
    // Um Pix anterior pode ter sido pago neste meio-tempo: confere antes de cobrar de novo.
    await conferirPagamentos(id);
    await criarPagamento(id, r.data.email);
  }
  return responder(await estadoDe(id));
});
