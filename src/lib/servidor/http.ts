import "server-only";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, limites } from "@/db";
import { avisarErro, mascarar, semParametros } from "./avisos";
import { anonimizar } from "./cofre";
import { ErroPublico } from "./erro";

export { ErroPublico };

const semCache = { "Cache-Control": "no-store" };
export const responder = (corpo: unknown, status = 200) => NextResponse.json(corpo, { status, headers: semCache });

export function responderPdf(pdf: Buffer, nome: string) {
  // Em pedaços: a hospedagem limita respostas inteiras a 4,5 MB, mas não as transmitidas aos poucos.
  let i = 0;
  const corpo = new ReadableStream<Uint8Array>({
    pull(c) {
      if (i >= pdf.length) return c.close();
      c.enqueue(new Uint8Array(pdf.subarray(i, (i += 256 * 1024))));
    },
  });
  return new Response(corpo, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="documento.pdf"; filename*=UTF-8''${encodeURIComponent(nome).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** Impede que outro site dispare ações usando o cookie da pessoa. */
function conferirOrigem(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") throw new ErroPublico("Origem não permitida.", 403);
  const origem = req.headers.get("origin");
  if (origem && URL.parse(origem)?.host !== req.headers.get("host")) throw new ErroPublico("Origem não permitida.", 403);
}

type Ctx<P> = { params: Promise<P> };
export function rota<P = object>(fn: (req: Request, params: P) => Promise<Response>, opcoes: { externa?: boolean } = {}) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      if (req.method !== "GET" && !opcoes.externa) conferirOrigem(req);
      return await fn(req, await ctx.params);
    } catch (e) {
      const onde = `${req.method} ${new URL(req.url).pathname}`;
      if (e instanceof ErroPublico) {
        // 503: falta configuração no servidor (ex.: token do Mercado Pago). As demais são situações normais de uso.
        if (e.status === 503) await avisarErro({ titulo: "Serviço indisponível", erro: e, onde });
        return responder({ erro: e.message }, e.status);
      }
      console.error(`[${mascarar(onde)}]`, semParametros(e));
      await avisarErro({ titulo: "Erro não tratado na rota de API", erro: e, onde });
      return responder({ erro: "Não foi possível concluir agora. Tente novamente em instantes." }, 500);
    }
  };
}

/** Lê o corpo contando os bytes de verdade: o Content-Length pode mentir. */
export async function lerBytes(req: Request, max: number) {
  if (Number(req.headers.get("content-length")) > max) throw new ErroPublico("Arquivo maior que o permitido.", 413);
  const partes: Uint8Array[] = [];
  let total = 0;
  const leitor = req.body?.getReader();
  while (leitor) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await leitor.cancel();
      throw new ErroPublico("Arquivo maior que o permitido.", 413);
    }
    partes.push(value);
  }
  return Buffer.concat(partes);
}

export async function lerJson(req: Request, max = 32 * 1024): Promise<unknown> {
  try {
    return JSON.parse((await lerBytes(req, max)).toString("utf8"));
  } catch (e) {
    if (e instanceof ErroPublico) throw e;
    throw new ErroPublico("Dados inválidos.");
  }
}

/** x-real-ip (definido pela hospedagem) ou o ÚLTIMO x-forwarded-for: o primeiro pode ser inventado pelo visitante. */
function ipDe(req: Request) {
  return req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
}

/** Conta no banco, e não em memória, para valer em todas as instâncias do servidor. */
async function contar(chave: string, janelaMs: number) {
  const agora = Date.now();
  const [r] = await db
    .insert(limites)
    .values({ chave, contagem: 1, ate: agora + janelaMs })
    .onConflictDoUpdate({
      target: limites.chave,
      set: {
        contagem: sql`case when ${limites.ate} < ${agora} then 1 else ${limites.contagem} + 1 end`,
        ate: sql`case when ${limites.ate} < ${agora} then ${agora + janelaMs} else ${limites.ate} end`,
      },
    })
    .returning({ n: limites.contagem });
  return r.n;
}
const muitas = () => new ErroPublico("Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.", 429);

const HORA = 3_600_000;
/** Limite por visitante (o IP é guardado só como código irreversível). */
export async function limitar(req: Request, acao: string, porHora: number) {
  if ((await contar(`${acao}:${anonimizar(ipDe(req))}`, HORA)) > porHora) throw muitas();
}

/** Teto por dia, somando todos os visitantes. Chame só depois de validar o pedido, para que pedidos falsos não o esgotem. */
export async function limitarGeral(acao: string, porDia: number) {
  const n = await contar(`${acao}:geral`, 24 * HORA);
  if (n <= porDia) return;
  // A contagem é única no banco: só o primeiro pedido acima do teto avisa.
  if (n === porDia + 1) await avisarErro({ nivel: "aviso", titulo: `Teto diário atingido: ${acao}`, erro: `Mais de ${porDia} em 24 horas. Novos pedidos estão sendo recusados.` });
  throw muitas();
}
