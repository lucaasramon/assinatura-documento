import "server-only";
import { site } from "@/lib/site";

/**
 * Avisos no Slack (pagamentos confirmados e erros), no mesmo formato da Central de Sistemas.
 * - Só envia na Vercel (produção ou prévia). Para testar no computador: AVISOS_LOCAL=1.
 * - Nunca lança e espera no máximo 3 segundos: um aviso não pode derrubar o pagamento.
 * - Nada de dado pessoal: e-mail, CPF e o código do documento são mascarados.
 * - O mesmo erro repetido vira um aviso só a cada 10 minutos, com a contagem no aviso seguinte.
 */
const JANELA_MS = 10 * 60_000;
const TIMEOUT_MS = 3_000;

function ambiente() {
  const v = process.env.VERCEL_ENV;
  if (v === "production") return { ativo: true, rotulo: "" };
  if (v) return { ativo: true, rotulo: `[${v}] ` };
  return { ativo: process.env.AVISOS_LOCAL === "1", rotulo: "[local] " };
}

/** Tira o que pode identificar alguém ou um documento e corta textos longos. */
export function mascarar(texto: string, max = 400) {
  const t = texto
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<e-mail>")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "<cpf>")
    .replace(/(\/(?:assinar|documentos|convites?)\/)[\w-]{22}/g, "$1<id>")
    .replace(/#[\w-]{43}(?![\w-])/g, "#<código>") // código de um link de assinatura
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** Slack trata &, < e > como marcação: escapa o texto vindo de fora. */
const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Erros de consulta trazem os parâmetros (e-mail, dados) na mensagem: usa só a causa. */
export const semParametros = (e: unknown) => (e instanceof Error && e.message.startsWith("Failed query") ? e.cause ?? "Falha no banco de dados" : e);

async function enviar(titulo: string, cor: string, corpo: string, rodape: string) {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url || !ambiente().ativo) return;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: titulo,
        attachments: [{
          color: cor,
          blocks: [
            { type: "section", text: { type: "mrkdwn", text: `*${titulo}*${corpo && `\n${corpo}`}` } },
            { type: "context", elements: [{ type: "mrkdwn", text: rodape }] },
          ],
        }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) console.error(`[avisos] o Slack recusou o aviso: HTTP ${r.status}`);
  } catch (e) {
    console.error("[avisos] falha ao enviar para o Slack", e);
  }
}

const vistos = new Map<string, { ate: number; suprimidos: number }>();

export async function avisarErro(a: {
  /** "erro" (vermelho) ou "aviso" (amarelo: falhou, mas o sistema se recupera). Padrão: erro. */
  nivel?: "erro" | "aviso";
  titulo: string;
  erro?: unknown;
  /** Rota ou tela em que aconteceu. */
  onde?: string;
}) {
  const causa = semParametros(a.erro);
  const titulo = mascarar(a.titulo, 150);
  const detalhe = causa ? mascarar(causa instanceof Error ? causa.message : String(causa)) : "";
  const chave = `${titulo}|${detalhe.slice(0, 120)}`;
  const agora = Date.now();
  const anterior = vistos.get(chave);
  if (anterior && anterior.ate > agora) {
    anterior.suprimidos++;
    return;
  }
  const repetidos = anterior?.suprimidos ?? 0;
  vistos.set(chave, { ate: agora + JANELA_MS, suprimidos: 0 });
  if (vistos.size > 500) for (const [k, v] of vistos) if (v.ate < agora) vistos.delete(k);

  const [icone, cor] = a.nivel === "aviso" ? ["🟡", "#f79009"] : ["🔴", "#d92d20"];
  const rodape = [
    site.nome,
    a.onde && `\`${escapar(mascarar(a.onde, 120))}\``,
    repetidos > 0 && `+${repetidos} ocorrência(s) desde o último aviso`,
  ].filter(Boolean).join(" · ");
  await enviar(`${icone} ${ambiente().rotulo}${escapar(titulo)}`, cor, escapar(detalhe), rodape);
}

export async function avisarPagamento(p: { codigo: string; valorCentavos: number; provedor: string }) {
  const valor = (p.valorCentavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const teste = p.provedor === "teste" ? " (pagamento de teste)" : "";
  await enviar(`💰 ${ambiente().rotulo}Pagamento confirmado · ${valor}${teste}`, "#12b76a", `Pedido *${escapar(p.codigo)}* · via ${escapar(p.provedor)}`, site.nome);
}
