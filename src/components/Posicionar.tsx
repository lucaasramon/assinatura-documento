"use client";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { juntar } from "@/lib/cliente/texto";
import type { Posicao } from "@/lib/tipos";
import { LIMITES } from "@/lib/site";
import { Paginas, type Medida } from "./Paginas";

export interface Assinatura { id: string; nome: string; imagem: string; /** largura ÷ altura da imagem */ proporcao: number }
export interface Marca extends Posicao { chave: number }
const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

interface Props {
  url: string;
  /** Ao menos uma. */
  assinaturas: Assinatura[];
  marcas: Marca[];
  setMarcas: (f: (m: Marca[]) => Marca[]) => void;
  /** Incluir no fim do arquivo a página com nome, data e hora de cada assinatura. */
  registro: boolean;
  setRegistro: (v: boolean) => void;
  ocupado: boolean;
  erro: string;
  aoAssinar: () => void;
  aoVerAssinaturas: () => void;
}

export function Posicionar({ url, assinaturas, marcas, setMarcas, registro, setRegistro, ocupado, erro, aoAssinar, aoVerAssinaturas }: Props) {
  const semLugar = assinaturas.filter((a) => !marcas.some((m) => m.assinatura === a.id));
  const [idAtiva, setIdAtiva] = useState((semLugar[0] ?? assinaturas[0]).id);
  const ativa = assinaturas.find((a) => a.id === idAtiva) ?? assinaturas[0];
  const minhas = marcas.filter((m) => m.assinatura === ativa.id);
  const varias = assinaturas.length > 1;
  const [medidas, setMedidas] = useState<Medida[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const seq = useRef(marcas.reduce((m, x) => Math.max(m, x.chave), 0));
  const colocando = useRef(false); // o foco dado à marca nova não troca a assinatura escolhida
  const arrasto = useRef<{ x: number; y: number; m: Marca; tamanho: boolean; l: number; a: number } | null>(null);

  /** Altura da assinatura como fração da altura da página. */
  const proporcaoDe = (id: string) => assinaturas.find((a) => a.id === id)?.proporcao ?? 3;
  const alturaDe = ({ assinatura, pagina }: Pick<Marca, "assinatura" | "pagina">, largura: number) => {
    const m = medidas[pagina];
    return m ? (largura * m.largura) / proporcaoDe(assinatura) / m.altura : 0;
  };
  const ajustar = (m: Marca): Marca => {
    const maxima = Math.min(0.9, medidas[m.pagina] ? 0.9 / alturaDe(m, 1) : 0.9);
    const largura = limitar(m.largura, 0.06, maxima);
    return { ...m, largura, x: limitar(m.x, 0, 1 - largura), y: limitar(m.y, 0, 1 - alturaDe(m, largura)) };
  };
  const trocar = (chave: number, f: (m: Marca) => Marca) => setMarcas((l) => l.map((m) => (m.chave === chave ? ajustar(f(m)) : m)));
  const atual = minhas.find((m) => m.chave === sel) ?? (minhas.length === 1 ? minhas[0] : undefined);
  const escolher = (id: string) => { setIdAtiva(id); setSel(null); setAdicionando(false); };
  const selecionar = (m: Marca) => {
    if (m.assinatura !== ativa.id) escolher(m.assinatura);
    setSel(m.chave);
  };

  /** Põe mais uma marca da assinatura escolhida. Se for a primeira dela, escolhe a próxima que ainda não tem lugar. */
  function acrescentar(pagina: number, onde: (m: Marca) => Marca) {
    const chave = ++seq.current;
    const largura = atual?.largura ?? (ativa.proporcao > 1.4 ? 0.28 : 0.16);
    setMarcas((l) => [...l, onde({ chave, assinatura: ativa.id, pagina, x: 0, y: 0, largura })]);
    setSel(chave);
    setAdicionando(false);
    const i = assinaturas.indexOf(ativa);
    const proxima = [...assinaturas.slice(i + 1), ...assinaturas.slice(0, i)].find((a) => semLugar.includes(a));
    if (!minhas.length && proxima) escolher(proxima.id);
    return chave;
  }
  const focar = (seletor: string) => document.querySelector<HTMLElement>(seletor)?.focus();
  /** Caminho de quem usa só o teclado: a marca nasce perto do fim da página, já com o foco, e as setas ajustam. */
  function colocar(pagina: number) {
    const existente = !adicionando && minhas.find((m) => m.pagina === pagina);
    if (existente) return focar(`[data-marca="${existente.chave}"]`);
    const n = marcas.filter((m) => m.pagina === pagina).length;
    const chave = flushSync(() => acrescentar(pagina, (m) => ajustar({ ...m, x: 0.5 - m.largura / 2, y: 0.8 - (n % 7) * 0.1 })));
    colocando.current = true;
    focar(`[data-marca="${chave}"]`);
    colocando.current = false;
  }

  function tocar(e: React.MouseEvent<HTMLDivElement>, pagina: number) {
    const b = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
    const por = (m: Marca) => ajustar({ ...m, pagina, x: px - m.largura / 2, y: py - alturaDe({ ...m, pagina }, m.largura) / 2 });
    if (atual && !adicionando) {
      setMarcas((l) => l.map((m) => (m.chave === atual.chave ? por(m) : m)));
      setSel(atual.chave);
    } else if (marcas.length < LIMITES.posicoes) {
      acrescentar(pagina, por);
    }
  }

  function pegar(e: PointerEvent<HTMLElement>, m: Marca, tamanho: boolean) {
    e.preventDefault();
    e.stopPropagation();
    const folha = e.currentTarget.closest(".folha-toque")!.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { x: e.clientX, y: e.clientY, m, tamanho, l: folha.width, a: folha.height };
    selecionar(m);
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
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remover(m); }
    else if (acoes[e.key]) { e.preventDefault(); trocar(m.chave, acoes[e.key]); }
  }
  function remover({ chave, pagina }: Marca) {
    flushSync(() => { setMarcas((l) => l.filter((m) => m.chave !== chave)); setSel(null); });
    focar(`[data-colocar="${pagina}"]`);
  }
  const livres = medidas.map((_, pagina) => pagina).filter((p) => !minhas.some((m) => m.pagina === p));
  const cheio = marcas.length >= LIMITES.posicoes;
  function repetir() {
    if (!atual) return;
    const novas = livres.slice(0, LIMITES.posicoes - marcas.length).map((pagina) => ajustar({ ...atual, pagina, chave: ++seq.current }));
    setMarcas((l) => [...l, ...novas]);
  }
  const deQuem = varias ? ` de ${ativa.nome}` : "";

  return (
    <div className="trabalho">
      <aside className="painel">
        <h1>Escolha onde assinar</h1>
        <p>{adicionando ? `Clique no lugar da nova assinatura${deQuem}.` : minhas.length ? `Arraste a assinatura${deQuem} para ajustar. Puxe o canto para mudar o tamanho.` : `Clique ou toque no documento, no lugar onde a assinatura${deQuem} deve ficar.`}</p>
        {varias && <fieldset className="escolha">
          <legend>Qual assinatura colocar</legend>
          {assinaturas.map((a) => {
            const n = marcas.filter((m) => m.assinatura === a.id).length;
            return (
              <label key={a.id} className="assinante">
                <input type="radio" name="assinatura" checked={a.id === ativa.id} onChange={() => escolher(a.id)} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="miniatura" src={a.imagem} alt="" />
                <span><strong>{a.nome}</strong><span className="nota">{n ? `Em ${n} ${n > 1 ? "lugares" : "lugar"}` : "Sem posição"}</span></span>
              </label>
            );
          })}
        </fieldset>}
        <div className="painel-acoes">
          {minhas.length > 0 && (adicionando || !cheio) && <button type="button" className="botao botao-claro" aria-pressed={adicionando} onClick={() => setAdicionando((v) => !v)}>{adicionando ? "Cancelar" : "Assinar em outro lugar"}</button>}
          {atual && livres.length > 0 && !cheio && <button type="button" className="botao botao-claro" onClick={repetir}>Repetir em todas as páginas</button>}
          <button type="button" className="botao-texto" onClick={aoVerAssinaturas}>Acrescentar ou mudar assinaturas</button>
        </div>
        {cheio && <p className="nota">O documento chegou ao limite de {LIMITES.posicoes} lugares assinados.</p>}
        <label className="caixa"><input type="checkbox" checked={registro} onChange={(e) => setRegistro(e.target.checked)} /><span>Incluir página com o registro das assinaturas<span className="nota">Nome, data e hora de cada pessoa, no fim do arquivo.</span></span></label>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="painel-fixo">
          {varias && <p role="status" className="situacao">Assinatura escolhida: <strong>{ativa.nome}</strong>.{marcas.length > 0 && semLugar.length > 0 && <> Sem posição no documento: <strong>{semLugar.length > 2 ? `${semLugar.length} pessoas` : juntar(semLugar.map((a) => a.nome))}</strong>.</>}</p>}
          <button type="button" className="botao botao-largo" disabled={!marcas.length || ocupado} onClick={aoAssinar}>
            {ocupado ? "Assinando…" : marcas.length > 1 ? `Assinar em ${marcas.length} lugares` : "Assinar documento"}
          </button>
        </div>
      </aside>
      <Paginas url={url} aoMedir={setMedidas} camada={(pagina) => (
        <div className="folha-toque" onClick={(e) => tocar(e, pagina)}>
          {!cheio && <button type="button" className="botao colocar" data-colocar={pagina} onClick={(e) => { e.stopPropagation(); colocar(pagina); }}>{varias ? `Colocar assinatura${deQuem} nesta página` : "Colocar nesta página"}</button>}
          {marcas.filter((m) => m.pagina === pagina).map((m) => {
            const dona = assinaturas.find((a) => a.id === m.assinatura);
            return dona && (
            <div key={m.chave} data-marca={m.chave} className={`marca${atual?.chave === m.chave ? " marca-atual" : ""}`} tabIndex={0} role="group"
              aria-label={`Assinatura de ${dona.nome} na página ${pagina + 1}. Setas movem, mais e menos mudam o tamanho, Delete remove.`}
              style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.largura * 100}%`, aspectRatio: dona.proporcao }}
              onClick={(e) => e.stopPropagation()} onFocus={() => { if (!colocando.current) selecionar(m); }} onKeyDown={(e) => tecla(e, m)}
              onPointerDown={(e) => pegar(e, m, false)} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={dona.imagem} alt="" draggable={false} />
              <button type="button" className="marca-remover" aria-label="Remover assinatura" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); remover(m); }}>×</button>
              <span className="marca-canto" onPointerDown={(e) => pegar(e, m, true)} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar} />
            </div>
            );
          })}
        </div>
      )} />
    </div>
  );
}
