/** Erro cuja mensagem pode ser mostrada à pessoa. Qualquer outro erro vira uma mensagem genérica. */
export class ErroPublico extends Error {
  constructor(mensagem: string, public status = 400) { super(mensagem); }
}
