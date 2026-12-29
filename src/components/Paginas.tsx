"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { abrirPdf, type PaginaPdf, type Pdf } from "@/lib/cliente/pdfjs";

export interface Medida { largura: number; altura: number }

/** Mostra todas as páginas do PDF. Cada uma só é desenhada quando chega perto da tela. */
export function Paginas({ url, convite, camada, aoMedir }: { url: string; convite?: string; camada?: (pagina: number) => ReactNode; aoMedir?: (m: Medida[]) => void }) {
  const [paginas, setPaginas] = useState<PaginaPdf[]>([]);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const medir = useRef(aoMedir);
  useEffect(() => { medir.current = aoMedir; });

  useEffect(() => {
    let vivo = true;
    let pdf: Pdf | undefined;
    (async () => {
      try {
        pdf = await abrirPdf(url, convite);
        const lista = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf!.getPage(i + 1)));
        if (!vivo) return;
        setErro(false);
        setPaginas(lista);
        medir.current?.(lista.map((p) => { const v = p.getViewport({ scale: 1 }); return { largura: v.width, altura: v.height }; }));
      } catch (e) {
        console.error(e);
        if (vivo) setErro(true);
      }
    })();
    return () => { vivo = false; void pdf?.loadingTask.destroy(); };
  }, [url, convite, tentativa]);

  if (erro) return <div className="folha-aviso" role="alert"><p>Não foi possível mostrar o documento.</p><button className="botao botao-claro" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</button></div>;
  if (!paginas.length) return <div className="folha-aviso" role="status">Abrindo o documento…</div>;
  return (
    <div className="folhas">
      {paginas.map((p, i) => (
        <figure key={i} className="folha-bloco">
          <Folha pagina={p} numero={i + 1}>{camada?.(i)}</Folha>
          <figcaption>Página {i + 1} de {paginas.length}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Folha({ pagina, numero, children }: { pagina: PaginaPdf; numero: number; children?: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const base = pagina.getViewport({ scale: 1 });

  useEffect(() => {
    const el = caixa.current!;
    let feito = 0;
    let tarefa: ReturnType<PaginaPdf["render"]> | undefined;
    let perto = false;
    const desenhar = async () => {
      const l = Math.round(el.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (!perto || !l || l <= feito || !tela.current) return;
      feito = l;
      tarefa?.cancel();
      const v = pagina.getViewport({ scale: l / base.width });
      const c = document.createElement("canvas");
      c.width = Math.round(v.width);
      c.height = Math.round(v.height);
      const t = (tarefa = pagina.render({ canvas: c, viewport: v }));
      try {
        await t.promise;
        const alvo = tela.current;
        if (!alvo) return;
        alvo.width = c.width;
        alvo.height = c.height;
        alvo.getContext("2d")!.drawImage(c, 0, 0);
      } catch (e) {
        if ((e as Error).name !== "RenderingCancelledException") console.error(e);
      }
    };
    const visao = new IntersectionObserver(([e]) => { perto = e.isIntersecting; void desenhar(); }, { rootMargin: "800px" });
    const tamanho = new ResizeObserver(() => void desenhar());
    visao.observe(el);
    tamanho.observe(el);
    return () => { visao.disconnect(); tamanho.disconnect(); tarefa?.cancel(); };
  }, [pagina, base.width]);

  return (
    <div ref={caixa} className="folha" style={{ aspectRatio: `${base.width} / ${base.height}` }}>
      <canvas ref={tela} role="img" aria-label={`Página ${numero} do documento`} />
      {children}
    </div>
  );
}
