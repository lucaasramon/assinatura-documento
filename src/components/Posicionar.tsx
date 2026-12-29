"use client";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Posicao } from "@/lib/tipos";
import { LIMITES } from "@/lib/site";
import { Paginas, type Medida } from "./Paginas";

export interface Marca extends Posicao { chave: number }
const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

interface Props {
  url: string;
  assinatura: string;
  /** largura ÷ altura da imagem da assinatura */
  proporcao: number;
  marcas: Marca[];
  setMarcas: (f: (m: Marca[]) => Marca[]) => void;
  ocupado: boolean;
  erro: string;
  aoAssinar: () => void;
  aoRefazer: () => void;
}

export function Posicionar({ url, assinatura, proporcao, marcas, setMarcas, ocupado, erro, aoAssinar, aoRefazer }: Props) {
  const [medidas, setMedidas] = useState<Medida[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const seq = useRef(marcas.reduce((m, x) => Math.max(m, x.chave), 0));
  const arrasto = useRef<{ x: number; y: number; m: Marca; tamanho: boolean; l: number; a: number } | null>(null);

  /** Altura da assinatura como fração da altura da página. */
  const alturaDe = (pagina: number, largura: number) => {
    const m = medidas[pagina];
    return m ? (largura * m.largura) / proporcao / m.altura : 0;
  };
  const ajustar = (m: Marca): Marca => {
    const maxima = Math.min(0.9, medidas[m.pagina] ? 0.9 / alturaDe(m.pagina, 1) : 0.9);
    const largura = limitar(m.largura, 0.06, maxima);
    return { ...m, largura, x: limitar(m.x, 0, 1 - largura), y: limitar(m.y, 0, 1 - alturaDe(m.pagina, largura)) };
  };
  const trocar = (chave: number, f: (m: Marca) => Marca) => setMarcas((l) => l.map((m) => (m.chave === chave ? ajustar(f(m)) : m)));
  const atual = marcas.find((m) => m.chave === sel) ?? (marcas.length === 1 ? marcas[0] : undefined);

  function tocar(e: React.MouseEvent<HTMLDivElement>, pagina: number) {
    const b = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
    const por = (m: Marca) => ajustar({ ...m, pagina, x: px - m.largura / 2, y: py - alturaDe(pagina, m.largura) / 2 });
    if (atual && !adicionando) {
      setMarcas((l) => l.map((m) => (m.chave === atual.chave ? por(m) : m)));
      setSel(atual.chave);
    } else if (marcas.length < LIMITES.posicoes) {
      const chave = ++seq.current;
      const largura = atual?.largura ?? (proporcao > 1.4 ? 0.28 : 0.16);
      setMarcas((l) => [...l, por({ chave, pagina, x: 0, y: 0, largura })]);
      setSel(chave);
      setAdicionando(false);
    }
  }

  function pegar(e: PointerEvent<HTMLElement>, m: Marca, tamanho: boolean) {
    e.preventDefault();
    e.stopPropagation();
    const folha = e.currentTarget.closest(".folha-toque")!.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { x: e.clientX, y: e.clientY, m, tamanho, l: folha.width, a: folha.height };
    setSel(m.chave);
  }
  function arrastar(e: PointerEvent) {
    const a = arrasto.current;
    if (!a) return;
    e.stopPropagation();
    const dx = (e.clientX - a.x) / a.l, dy = (e.clientY - a.y) / a.a;
    trocar(a.m.chave, () => (a.tamanho ? { ...a.m, largura: Math.min(a.m.largura + dx, 1 - a.m.x) } : { ...a.m, x: a.m.x + dx, y: a.m.y + dy }));
  }
  const soltar = () => { arrasto.current = null; };

  function tecla(e: KeyboardEvent, m: Marca) {
    if (e.target !== e.currentTarget) return;
    const p = e.shiftKey ? 0.05 : 0.01;
    const acoes: Record<string, (x: Marca) => Marca> = {
      ArrowLeft: (x) => ({ ...x, x: x.x - p }), ArrowRight: (x) => ({ ...x, x: x.x + p }),
      ArrowUp: (x) => ({ ...x, y: x.y - p }), ArrowDown: (x) => ({ ...x, y: x.y + p }),
      "+": (x) => ({ ...x, largura: x.largura + 0.02 }), "=": (x) => ({ ...x, largura: x.largura + 0.02 }), "-": (x) => ({ ...x, largura: x.largura - 0.02 }),
    };
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remover(m.chave); }
    else if (acoes[e.key]) { e.preventDefault(); trocar(m.chave, acoes[e.key]); }
  }
  const remover = (chave: number) => { setMarcas((l) => l.filter((m) => m.chave !== chave)); setSel(null); };
  const repetir = () => atual && setMarcas((l) => [
    ...l,
    ...medidas.map((_, pagina) => pagina).filter((p) => !l.some((m) => m.pagina === p)).map((pagina) => ajustar({ ...atual, pagina, chave: ++seq.current })),
  ]);
  const faltamPaginas = medidas.length > 1 && medidas.some((_, p) => !marcas.some((m) => m.pagina === p));

  return (
    <div className="trabalho">
      <aside className="painel">
        <h1>Escolha onde assinar</h1>
        <p>{adicionando ? "Clique no lugar da nova assinatura." : marcas.length ? "Arraste a assinatura para ajustar. Puxe o canto para mudar o tamanho." : "Clique ou toque no documento, no lugar onde a assinatura deve ficar."}</p>
        <div className="painel-acoes">
          {marcas.length > 0 && <button type="button" className="botao botao-claro" aria-pressed={adicionando} onClick={() => setAdicionando((v) => !v)}>{adicionando ? "Cancelar" : "Assinar em outro lugar"}</button>}
          {atual && faltamPaginas && <button type="button" className="botao botao-claro" onClick={repetir}>Repetir em todas as páginas</button>}
          <button type="button" className="botao-texto" onClick={aoRefazer}>Desenhar outra assinatura</button>
        </div>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="painel-fixo">
          <button type="button" className="botao botao-largo" disabled={!marcas.length || ocupado} onClick={aoAssinar}>
            {ocupado ? "Assinando…" : marcas.length > 1 ? `Assinar em ${marcas.length} lugares` : "Assinar documento"}
          </button>
        </div>
      </aside>
      <Paginas url={url} aoMedir={setMedidas} camada={(pagina) => (
        <div className="folha-toque" onClick={(e) => tocar(e, pagina)}>
          {marcas.filter((m) => m.pagina === pagina).map((m) => (
            <div key={m.chave} className={`marca${atual?.chave === m.chave ? " marca-atual" : ""}`} tabIndex={0} role="group"
              aria-label={`Assinatura na página ${pagina + 1}. Setas movem, mais e menos mudam o tamanho, Delete remove.`}
              style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.largura * 100}%`, aspectRatio: proporcao }}
              onClick={(e) => e.stopPropagation()} onFocus={() => setSel(m.chave)} onKeyDown={(e) => tecla(e, m)}
              onPointerDown={(e) => pegar(e, m, false)} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assinatura} alt="" draggable={false} />
              <button type="button" className="marca-remover" aria-label="Remover assinatura" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); remover(m.chave); }}>×</button>
              <span className="marca-canto" onPointerDown={(e) => pegar(e, m, true)} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar} />
            </div>
          ))}
        </div>
      )} />
    </div>
  );
}
