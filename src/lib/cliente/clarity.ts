import { CLARITY_ID } from "@/lib/clarity";

type Fila = ((...a: unknown[]) => void) & { q?: unknown[][] };
declare global { interface Window { clarity?: Fila } }

let parado = false;

export function carregarClarity() {
  if (!CLARITY_ID || parado || window.clarity) return;
  const fila: Fila = (...a) => {
    // Sem isto, o Clarity grava o cookie _clck ao iniciar e só o apaga instantes depois, ao ler o consentimento negado.
    if (a[0] === "start" && a[1] && typeof a[1] === "object") Object.assign(a[1], { track: false });
    (fila.q ??= []).push(a);
  };
  window.clarity = fila;
  // Sem banner, sem consentimento: o Clarity trabalha sem cookies.
  fila("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
  const s = document.createElement("script");
  s.async = true;
  s.crossOrigin = "anonymous"; // o navegador não envia nem aceita cookies da Microsoft neste pedido
  s.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
  document.head.append(s);
}

/**
 * Encerra a gravação até a página ser recarregada. Chame antes de tocar em qualquer arquivo: o Clarity lê quadros da
 * mesma origem, como o que converte o Word. Se ele ainda estiver carregando, o "stop" fica na fila e roda logo após o início.
 */
export function pararClarity() {
  parado = true;
  window.clarity?.("stop");
}
