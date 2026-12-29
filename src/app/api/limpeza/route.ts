import { iguais } from "@/lib/servidor/cofre";
import { limparSobras, limparVencidos } from "@/lib/servidor/documentos";
import { ErroPublico, responder, rota } from "@/lib/servidor/http";

export const maxDuration = 60;

/** Chamada todo dia pelo cron da Vercel (vercel.json). */
export const GET = rota(async (req) => {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || !iguais(req.headers.get("authorization") ?? "", `Bearer ${segredo}`)) throw new ErroPublico("Não autorizado.", 401);
  return responder({ apagados: await limparVencidos(), sobras: await limparSobras() });
});
