import { useEffect, useRef } from "react";

/** Leva o foco ao título da tela, para quem usa teclado ou leitor de tela não ficar em um botão que já sumiu. */
export function focarTitulo() {
  const h1 = document.querySelector<HTMLElement>("#conteudo h1");
  if (!h1) return;
  h1.tabIndex = -1;
  h1.focus({ preventScroll: true });
}

/** A cada mudança de `tela`, volta ao topo e foca o título. A primeira tela mostrada não recebe foco; `null` é "carregando". */
export function useFocoNaTela(tela: string | null) {
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    if (!tela || tela === anterior.current) return;
    window.scrollTo(0, 0);
    if (anterior.current) focarTitulo();
    anterior.current = tela;
  }, [tela]);
}
