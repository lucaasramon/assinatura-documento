import { LIMITES } from "@/lib/site";

export const msg = (e: unknown) => (e instanceof Error ? e.message : "Algo deu errado. Tente de novo.");
export const quando = (ms: number) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const juntar = (nomes: string[]) => new Intl.ListFormat("pt-BR").format(nomes);
export const arrumarNome = (v: string) => v.trim().replace(/\s+/g, " ");

/** Explica o que falta no nome, ou devolve "" se ele serve. */
export function erroNoNome(nome: string) {
  if (!nome) return "Escreva o nome completo de quem está assinando.";
  if (nome.length < 2) return "O nome precisa ter pelo menos 2 letras.";
  return nome.length > LIMITES.nomeAssinante ? `O nome pode ter até ${LIMITES.nomeAssinante} letras.` : "";
}
