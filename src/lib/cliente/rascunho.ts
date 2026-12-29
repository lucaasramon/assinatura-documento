import { LIMITES } from "@/lib/site";
import type { Posicao } from "@/lib/tipos";

/** Posições ainda não aplicadas, guardadas só nesta aba para sobreviver a um recarregamento. Sem nomes nem imagens. */
interface Rascunho { marcas: (Posicao & { chave: number })[]; registro: boolean }
const chaveDe = (id: string) => `posicoes:${id}`;

const fracao = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;
function ehPosicao(v: unknown): v is Posicao {
  const p = v as Partial<Posicao> | null;
  return !!p && typeof p === "object" && typeof p.assinatura === "string" && Number.isInteger(p.pagina) && p.pagina! >= 0
    && fracao(p.x) && fracao(p.y) && fracao(p.largura) && p.largura > 0;
}

// O armazenamento pode estar bloqueado no navegador: nesse caso nada é guardado e o resto funciona igual.
export function lerRascunho(id: string): Rascunho | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(chaveDe(id)) ?? "null");
    if (!r || !Array.isArray(r.marcas)) return null;
    const marcas = (r.marcas as unknown[]).filter(ehPosicao).slice(0, LIMITES.posicoes)
      .map(({ assinatura, pagina, x, y, largura }, i) => ({ assinatura, pagina, x, y, largura, chave: i + 1 }));
    return { marcas, registro: r.registro !== false };
  } catch { return null; }
}
export function guardarRascunho(id: string, { marcas, registro }: Rascunho) {
  try {
    sessionStorage.setItem(chaveDe(id), JSON.stringify({ marcas: marcas.map(({ assinatura, pagina, x, y, largura }) => ({ assinatura, pagina, x, y, largura })), registro }));
  } catch {}
}
export function apagarRascunho(id: string) {
  try { sessionStorage.removeItem(chaveDe(id)); } catch {}
}
