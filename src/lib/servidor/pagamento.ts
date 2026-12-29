import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { and, desc, eq, lt, ne } from "drizzle-orm";
import { db, documentos, pedidos, type Pix, type StatusPedido } from "@/db";
import { LIMITES, PRECO_CENTAVOS, site } from "@/lib/site";
import { avisarErro, avisarPagamento, semParametros } from "./avisos";
import { iguais } from "./cofre";
import { ErroPublico } from "./http";

/** Mesma integração da Central de Sistemas: Pix pela API do Mercado Pago, status sempre conferido na própria API. */
const producao = process.env.NODE_ENV === "production";
// Fora de produção, os testes apontam para um Mercado Pago falso.
const API = `${(!producao && process.env.MERCADOPAGO_API_URL) || "https://api.mercadopago.com"}/v1/payments`;
const VALIDADE_PIX = 30 * 60_000;

interface PagamentoMp {
  id: number;
  status: string;
  external_reference?: string;
  transaction_amount?: number;
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
}

export function modoPagamento() {
  if (process.env.MERCADOPAGO_ACCESS_TOKEN) return "pix" as const;
  if (!producao) return "teste" as const;
  throw new ErroPublico("O pagamento está indisponível no momento. Tente mais tarde.", 503);
}

async function chamarMp(caminho: string, init: RequestInit = {}) {
  const r = await fetch(`${API}${caminho}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`, "Content-Type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Mercado Pago HTTP ${r.status}: ${(await r.text().catch(() => "")).slice(0, 200)}`);
  return (await r.json()) as PagamentoMp;
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// Prefixo "A-" para não se confundir com os pedidos "P-" da Central na mesma conta.
const gerarCodigo = () => `A-${Array.from({ length: 10 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("")}`;

export const pedidosDe = (documentoId: string) =>
  db.select().from(pedidos).where(eq(pedidos.documentoId, documentoId)).orderBy(desc(pedidos.criadoEm));

export async function criarPagamento(documentoId: string, email: string) {
  const modo = modoPagamento();
  const existentes = await pedidosDe(documentoId);
  if (existentes.some((p) => p.status === "pago")) return;
  if (existentes.some((p) => p.status === "pendente" && p.email === email && p.pix && p.pix.expiraEm > Date.now() + 60_000)) return;

  const codigo = gerarCodigo();
  const expira = Date.now() + VALIDADE_PIX;
  await db.insert(pedidos).values({ codigo, documentoId, email, valorCentavos: PRECO_CENTAVOS, provedor: modo });
  let pix: Pix = { copiaECola: "", expiraEm: expira };
  let referencia: string | undefined;
  if (modo === "pix") {
    let p: PagamentoMp;
    try {
      p = await chamarMp("", {
        method: "POST",
        headers: { "X-Idempotency-Key": codigo },
        body: JSON.stringify({
          transaction_amount: PRECO_CENTAVOS / 100,
          description: `Assinatura de documento - ${site.nome}`,
          payment_method_id: "pix",
          external_reference: codigo,
          payer: { email },
          date_of_expiration: new Date(expira).toISOString(),
          // O Mercado Pago só aceita endereço público https; em localhost a confirmação vem pela consulta.
          ...(site.url.startsWith("https://") ? { notification_url: `${site.url}/api/webhooks/mercadopago` } : {}),
        }),
      });
    } catch (e) {
      console.error("[pagamento] falha ao gerar Pix", semParametros(e));
      await avisarErro({ titulo: "Falha ao gerar o Pix", erro: e });
      await db.update(pedidos).set({ status: "cancelado" }).where(eq(pedidos.codigo, codigo));
      throw new ErroPublico("Não foi possível gerar o Pix agora. Confira o e-mail e tente de novo.", 502);
    }
    const t = p.point_of_interaction?.transaction_data;
    if (!t?.qr_code) throw new Error("Mercado Pago não devolveu o código Pix");
    referencia = String(p.id);
    pix = { copiaECola: t.qr_code, qrBase64: t.qr_code_base64, expiraEm: expira };
  }
  await db.update(pedidos).set({ pix, referenciaExterna: referencia }).where(eq(pedidos.codigo, codigo));
  // O arquivo não pode vencer enquanto a pessoa paga.
  const minimo = new Date(expira + 2 * 3_600_000);
  await db.update(documentos).set({ expiraEm: minimo }).where(and(eq(documentos.id, documentoId), lt(documentos.expiraEm, minimo)));
}

async function mudarStatus(codigo: string, documentoId: string, status: StatusPedido) {
  const pago = status === "pago";
  const mudou = await db
    .update(pedidos)
    .set({ status, ...(pago ? { pagoEm: new Date() } : {}) })
    .where(and(eq(pedidos.codigo, codigo), ne(pedidos.status, status)))
    .returning({ codigo: pedidos.codigo, valorCentavos: pedidos.valorCentavos, provedor: pedidos.provedor });
  if (pago && mudou.length) {
    await db.update(documentos)
      .set({ expiraEm: new Date(Date.now() + LIMITES.horasDisponivel * 3_600_000) })
      .where(eq(documentos.id, documentoId));
    // Só quem mudou o status chega aqui: webhook e consulta simultâneos geram um aviso só.
    await avisarPagamento(mudou[0]);
  }
}

/** Busca o status verdadeiro no Mercado Pago. Nunca confia no que chega por notificação ou pelo navegador. */
export async function sincronizarPagamento(idPagamento: string) {
  if (!process.env.MERCADOPAGO_ACCESS_TOKEN) return;
  const [pedido] = await db.select().from(pedidos).where(eq(pedidos.referenciaExterna, idPagamento)).limit(1);
  if (!pedido) return; // pagamento de outro sistema da mesma conta
  const p = await chamarMp(`/${encodeURIComponent(idPagamento)}`);
  const status: StatusPedido | null =
    p.status === "approved" ? "pago"
    : p.status === "refunded" || p.status === "charged_back" ? "reembolsado"
    : p.status === "rejected" || p.status === "cancelled" ? "cancelado"
    : null;
  if (!status) return;
  if (status === "pago" && (p.external_reference !== pedido.codigo || Math.round((p.transaction_amount ?? 0) * 100) < pedido.valorCentavos)) {
    console.error("[pagamento] aprovado, mas não confere com o pedido", { codigo: pedido.codigo, referencia: p.external_reference, valor: p.transaction_amount });
    await avisarErro({ titulo: "Pagamento aprovado, mas não confere com o pedido", erro: `Pedido ${pedido.codigo}, valor recebido ${p.transaction_amount}` });
    return;
  }
  await mudarStatus(pedido.codigo, pedido.documentoId, status);
}

/** Confere os Pix pendentes de um documento, no máximo uma vez a cada 4 segundos por pedido. */
export async function conferirPagamentos(documentoId: string) {
  let lista = await pedidosDe(documentoId);
  if (lista.some((p) => p.status === "pago")) return lista;
  let consultou = false;
  for (const p of lista.filter((x) => x.status === "pendente" && x.referenciaExterna).slice(0, 3)) {
    const agora = Date.now();
    const vez = await db.update(pedidos).set({ consultadoEm: agora })
      .where(and(eq(pedidos.codigo, p.codigo), lt(pedidos.consultadoEm, agora - 4000))).returning({ c: pedidos.codigo });
    if (!vez.length) continue;
    consultou = true;
    await sincronizarPagamento(p.referenciaExterna!).catch(async (e) => {
      console.error("[pagamento] falha na consulta", semParametros(e));
      await avisarErro({ nivel: "aviso", titulo: "Falha ao consultar pagamento no Mercado Pago", erro: e });
    });
  }
  if (consultou) lista = await pedidosDe(documentoId);
  return lista;
}

/** Só existe fora de produção e sem token configurado. */
export async function simularPagamento(documentoId: string) {
  if (modoPagamento() !== "teste") throw new ErroPublico("Indisponível.", 404);
  const p = (await pedidosDe(documentoId)).find((x) => x.status === "pendente" && x.provedor === "teste");
  if (p) await mudarStatus(p.codigo, documentoId, "pago");
}

/** Quem apaga o documento não deve conseguir pagar por ele depois. */
export async function cancelarPendentes(documentoId: string) {
  for (const p of await pedidosDe(documentoId)) {
    if (p.status !== "pendente") continue;
    try {
      if (p.referenciaExterna) await chamarMp(`/${p.referenciaExterna}`, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) });
      await mudarStatus(p.codigo, documentoId, "cancelado");
    } catch (e) {
      // Pode já ter sido pago: continua pendente e o webhook registra a situação verdadeira.
      console.error("[pagamento] falha ao cancelar Pix", semParametros(e));
    }
  }
}

/** Confere a assinatura x-signature do Mercado Pago. Em produção, sem segredo configurado, nada é aceito. */
export function notificacaoValida(req: Request, id: string) {
  const segredo = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!segredo) return !producao;
  const partes = Object.fromEntries((req.headers.get("x-signature") ?? "").split(",").map((p) => p.trim().split("=")));
  if (!partes.ts || !partes.v1) return false;
  const texto = `id:${id.toLowerCase()};request-id:${req.headers.get("x-request-id") ?? ""};ts:${partes.ts};`;
  return iguais(createHmac("sha256", segredo).update(texto).digest("hex"), partes.v1);
}
