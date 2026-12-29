let enviados = 0;

/** Manda um erro do navegador ao servidor, que avisa no Slack. No máximo 5 por carregamento de página. */
export function reportarErro(tipo: "janela" | "promessa" | "tela", erro: unknown, origem?: string) {
  if (typeof window === "undefined" || enviados >= 5) return;
  const mensagem = (erro instanceof Error ? erro.message : String(erro ?? "")).trim().slice(0, 500);
  if (!mensagem) return;
  enviados++;
  const pilha = erro instanceof Error ? erro.stack?.split("\n").slice(0, 4).join("\n") : undefined;
  const corpo = JSON.stringify({ tipo, mensagem, origem: (origem ?? pilha)?.slice(0, 500), caminho: window.location.pathname.slice(0, 300) });
  if (navigator.sendBeacon?.("/api/erros", corpo)) return;
  fetch("/api/erros", { method: "POST", body: corpo, keepalive: true }).catch(() => {});
}

/** Ruído que não é do sistema: extensões do navegador e avisos inofensivos. */
export function eRuido(mensagem: string, arquivo?: string) {
  if (/^Script error\.?$|ResizeObserver loop/i.test(mensagem)) return true;
  if (!arquivo) return false;
  return URL.parse(arquivo, window.location.href)?.origin !== window.location.origin;
}
