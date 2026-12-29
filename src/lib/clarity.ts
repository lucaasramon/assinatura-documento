/** Microsoft Clarity: grava a tela, por isso só existe nas páginas públicas listadas aqui. Página nova fica de fora até entrar na lista. */
const id = process.env.NEXT_PUBLIC_CLARITY_ID ?? "";
/** Vazio quando não há ID válido ou fora de produção: nesse caso nada muda no site. */
export const CLARITY_ID = process.env.NODE_ENV === "production" && /^[a-z0-9]+$/.test(id) ? id : "";
/** Nunca acrescente /assinar/* nem /convite/*: elas mostram documentos, nomes e assinaturas. */
export const PAGINAS_CLARITY = ["/", "/assinar-pdf-online", "/assinar-documento-word", "/validade-juridica", "/privacidade", "/termos"];
