import type { Instrumentation } from "next";

/** Erros não tratados no servidor viram aviso no Slack. As rotas de API que usam rota() avisam por lá. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { avisarErro } = await import("@/lib/servidor/avisos");
  const tipo = { render: "ao montar a página", route: "na rota de API", action: "numa ação do servidor", proxy: "no proxy" }[context.routeType];
  // Sem a query string: pode conter identificadores do visitante.
  await avisarErro({ titulo: `Erro não tratado ${tipo}`, erro: err, onde: `${request.method} ${request.path.split("?")[0]}` });
};
