import { avisarErro } from "@/lib/servidor/avisos";
import { limitar, lerJson, responder, rota } from "@/lib/servidor/http";
import { notificacaoValida, sincronizarPagamento } from "@/lib/servidor/pagamento";

/** A notificação só diz "o pagamento X mudou". O status é buscado na API, então um aviso falso não libera nada. */
export const POST = rota(async (req) => {
  await limitar(req, "webhook", 2000);
  const url = new URL(req.url);
  const corpo = (await lerJson(req).catch(() => null)) as { type?: string; data?: { id?: string | number } } | null;
  const tipo = corpo?.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  // A assinatura do Mercado Pago cobre o data.id da URL.
  const id = String(url.searchParams.get("data.id") ?? corpo?.data?.id ?? url.searchParams.get("id") ?? "");
  if (tipo !== "payment" || !/^\d{1,20}$/.test(id)) return responder({ ok: true, ignorado: true });
  if (!notificacaoValida(req, id)) {
    console.warn("[webhook] assinatura inválida", { id });
    await avisarErro({ nivel: "aviso", titulo: "Notificação do Mercado Pago com assinatura inválida", onde: "POST /api/webhooks/mercadopago" });
    return responder({ ok: false }, 401);
  }
  await sincronizarPagamento(id); // se falhar, o 500 faz o Mercado Pago tentar de novo
  return responder({ ok: true });
}, { externa: true });
