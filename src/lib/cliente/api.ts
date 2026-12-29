import { LIMITES } from "@/lib/site";
import type { Preparado } from "./preparar";

export class ErroApi extends Error {
  constructor(mensagem: string, public status: number) { super(mensagem); }
}

export async function chamar<T>(url: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new ErroApi("Sem conexão com a internet. Verifique e tente de novo.", 0);
  }
  const corpo = await r.json().catch(() => null);
  if (!r.ok) throw new ErroApi(corpo?.erro ?? "Não foi possível concluir agora. Tente novamente em instantes.", r.status);
  return corpo as T;
}

export const enviarJson = <T,>(url: string, dados: unknown) =>
  chamar<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) });

/** Envia em partes de 1 MB, três por vez, e pede a inspeção no final. */
export async function enviarArquivo({ nome, tipo, dados }: Preparado, progresso: (fracao: number) => void) {
  const { id } = await enviarJson<{ id: string }>("/api/documentos", { nome, tipo, tamanho: dados.size });
  const total = Math.ceil(dados.size / LIMITES.parteBytes);
  let proxima = 0, prontas = 0;
  const trabalhar = async () => {
    while (proxima < total) {
      const n = proxima++;
      const body = dados.slice(n * LIMITES.parteBytes, (n + 1) * LIMITES.parteBytes);
      const enviar = () => chamar(`/api/documentos/${id}/partes/${n}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body });
      await enviar().catch((e) => { if (e instanceof ErroApi && e.status >= 400 && e.status < 500) throw e; return enviar(); });
      progresso(++prontas / total);
    }
  };
  await Promise.all([trabalhar(), trabalhar(), trabalhar()]);
  await chamar(`/api/documentos/${id}/finalizar`, { method: "POST" });
  return id;
}
