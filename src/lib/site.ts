/** Nome, preço e limites do sistema. Tudo o que muda com frequência fica aqui. */
export const site = {
  nome: "Assinar Documentos",
  url: (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  ).replace(/\/$/, ""),
  contatoEmail: process.env.NEXT_PUBLIC_CONTATO_EMAIL || "",
};

export const PRECO_CENTAVOS = 190;
export const PRECO_TEXTO = (PRECO_CENTAVOS / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");

export const LIMITES = {
  arquivoBytes: 15 * 1024 * 1024,
  parteBytes: 1024 * 1024,
  assinaturaBytes: 400 * 1024,
  paginas: 60,
  posicoes: 200,
  /** Assinaturas mais links em aberto, por documento. */
  assinantes: 10,
  nomeAssinante: 80,
  horasDisponivel: 24,
};
