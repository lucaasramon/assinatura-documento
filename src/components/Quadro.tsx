"use client";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

type Ponto = [x: number, y: number, espessura: number];
const CORES = { azul: "#12357e", preto: "#111111" };

function pintar(g: CanvasRenderingContext2D, tracos: Ponto[][], cor: string) {
  g.strokeStyle = g.fillStyle = cor;
  g.lineCap = g.lineJoin = "round";
  for (const t of tracos) {
    if (t.length === 1) { g.beginPath(); g.arc(t[0][0], t[0][1], 1.6, 0, 7); g.fill(); continue; }
    let [ax, ay] = t[0];
    for (let i = 1; i < t.length; i++) {
      const [px, py] = t[i - 1], [x, y, e] = t[i];
      const mx = i === t.length - 1 ? x : (px + x) / 2, my = i === t.length - 1 ? y : (py + y) / 2;
      g.beginPath(); g.lineWidth = e; g.moveTo(ax, ay); g.quadraticCurveTo(px, py, mx, my); g.stroke();
      ax = mx; ay = my;
    }
  }
}

/** Quadro para assinar com o dedo, a caneta ou o mouse. Devolve um PNG transparente, recortado no traço. */
export function Quadro({ aoConfirmar, ocupado, textoBotao = "Usar esta assinatura" }: { aoConfirmar: (png: Blob) => void; ocupado: boolean; textoBotao?: string }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const tracos = useRef<Ponto[][]>([]);
  const atual = useRef<{ id: number; tempo: number } | null>(null);
  const [qtd, setQtd] = useState(0);
  const [cor, setCor] = useState<keyof typeof CORES>("azul");
  const [erro, setErro] = useState("");

  const redesenhar = useCallback(() => {
    const c = tela.current;
    if (!c) return;
    const r = Math.max(1, window.devicePixelRatio || 1);
    if (c.width !== Math.round(c.clientWidth * r)) c.width = Math.round(c.clientWidth * r);
    if (c.height !== Math.round(c.clientHeight * r)) c.height = Math.round(c.clientHeight * r);
    const g = c.getContext("2d")!;
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, c.clientWidth, c.clientHeight);
    pintar(g, tracos.current, CORES[cor]);
  }, [cor]);

  useEffect(() => {
    redesenhar();
    const o = new ResizeObserver(redesenhar);
    if (tela.current) o.observe(tela.current);
    return () => o.disconnect();
  }, [redesenhar]);

  const ponto = (e: { clientX: number; clientY: number }) => {
    const b = tela.current!.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top] as const;
  };
  function comecar(e: PointerEvent<HTMLCanvasElement>) {
    if (atual.current || (e.pointerType === "mouse" && e.button)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    atual.current = { id: e.pointerId, tempo: e.timeStamp };
    tracos.current.push([[...ponto(e), 2.6]]);
    setErro("");
    redesenhar();
  }
  function mover(e: PointerEvent<HTMLCanvasElement>) {
    if (atual.current?.id !== e.pointerId) return;
    const t = tracos.current.at(-1)!;
    const juntos = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of juntos.length ? juntos : [e.nativeEvent]) {
      const [x, y] = ponto(ev);
      const [ux, uy, ue] = t.at(-1)!;
      const d = Math.hypot(x - ux, y - uy);
      if (d < 1) continue;
      // Traço rápido fica mais fino, como em uma caneta.
      const v = d / Math.max(1, ev.timeStamp - atual.current.tempo);
      atual.current.tempo = ev.timeStamp;
      t.push([x, y, ue * 0.7 + Math.max(1.4, 3.4 - v * 1.1) * 0.3]);
    }
    redesenhar();
  }
  function terminar(e: PointerEvent) {
    if (atual.current?.id !== e.pointerId) return;
    atual.current = null;
    setQtd(tracos.current.length);
  }
  const mudar = (novo: Ponto[][]) => { tracos.current = novo; setQtd(novo.length); redesenhar(); };

  function confirmar() {
    const pts = tracos.current.flat();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const m = 6, x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m;
    const l = Math.max(...xs) + m - x0, a = Math.max(...ys) + m - y0;
    if (pts.length < 8 || Math.max(l, a) < 40) return setErro("A assinatura está muito pequena. Use mais espaço do quadro.");
    const f = Math.min(4, 1400 / l, 700 / a);
    const c = document.createElement("canvas");
    c.width = Math.ceil(l * f);
    c.height = Math.ceil(a * f);
    const g = c.getContext("2d")!;
    g.scale(f, f);
    g.translate(-x0, -y0);
    pintar(g, tracos.current, CORES[cor]);
    c.toBlob((b) => (b ? aoConfirmar(b) : setErro("Não foi possível salvar a assinatura. Tente de novo.")), "image/png");
  }

  return (
    <div>
      <div className="quadro">
        <canvas ref={tela} aria-label="Quadro de assinatura. Desenhe com o dedo ou com o mouse." role="img"
          onPointerDown={comecar} onPointerMove={mover} onPointerUp={terminar} onPointerCancel={terminar} />
        <span className="quadro-linha" aria-hidden="true">Assine sobre a linha</span>
      </div>
      <div className="linha-acoes">
        <fieldset className="cores">
          <legend className="oculto">Cor da caneta</legend>
          {(Object.keys(CORES) as (keyof typeof CORES)[]).map((k) => (
            <label key={k}><input type="radio" name="cor" checked={cor === k} onChange={() => setCor(k)} /><span style={{ background: CORES[k] }} />{k === "azul" ? "Azul" : "Preta"}</label>
          ))}
        </fieldset>
        <div>
          <button type="button" className="botao-texto" disabled={!qtd} onClick={() => mudar(tracos.current.slice(0, -1))}>Desfazer</button>
          <button type="button" className="botao-texto" disabled={!qtd} onClick={() => mudar([])}>Limpar</button>
        </div>
      </div>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <button type="button" className="botao botao-largo" disabled={!qtd || ocupado} onClick={confirmar}>{ocupado ? "Salvando…" : textoBotao}</button>
    </div>
  );
}
