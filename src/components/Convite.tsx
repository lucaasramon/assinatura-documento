"use client";
import { useState } from "react";
import { encode } from "uqr";
import type { Estado } from "@/lib/tipos";

/** Endereço que o outro aparelho consegue abrir. Em desenvolvimento, "localhost" no celular seria o próprio celular. */
function enderecoDe(id: string, { codigo, ipRede }: NonNullable<Estado["convite"]>) {
  const { protocol, hostname, port, origin } = window.location;
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  return `${local && ipRede ? `${protocol}//${ipRede}${port && `:${port}`}` : origin}/convite/${id}#${codigo}`;
}

function Qr({ texto }: { texto: string }) {
  const { data, size } = encode(texto, { ecc: "M", border: 4 });
  const d = data.flatMap((linha, y) => linha.map((cheio, x) => (cheio ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code para assinar em outro aparelho" shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

/** Link e QR code já criados. A tela de quem enviou avança sozinha quando a assinatura chega. */
export function Convite({ estado, ocupado, aoCancelar, aoTrocar }: { estado: Estado; ocupado: boolean; aoCancelar: () => void; aoTrocar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const link = enderecoDe(estado.id, estado.convite!);
  const texto = "Leia o documento e faça sua assinatura neste link:";
  async function copiar() {
    try { await navigator.clipboard.writeText(link); } catch {
      document.querySelector<HTMLInputElement>("#link-convite")?.select();
      document.execCommand("copy");
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 3000);
  }
  // Fechar a janela de compartilhar sem escolher nada também cai no catch.
  const compartilhar = () => void navigator.share({ title: "Assinar documento", text: texto, url: link }).catch(() => {});
  return (
    <div className="convite">
      <h1>Assine em outro aparelho</h1>
      <p>Aponte a câmera do celular ou tablet para o QR code e assine por lá.</p>
      <Qr texto={link} />
      <label htmlFor="link-convite">Ou envie o link para quem vai assinar</label>
      <input id="link-convite" readOnly value={link} onFocus={(e) => e.target.select()} />
      <button type="button" className="botao botao-largo" onClick={copiar}>{copiado ? "Link copiado" : "Copiar link"}</button>
      <a className="botao botao-claro" href={`https://wa.me/?text=${encodeURIComponent(`${texto} ${link}`)}`} target="_blank" rel="noopener noreferrer">Enviar pelo WhatsApp</a>
      {typeof navigator.share === "function" && <button type="button" className="botao botao-claro" onClick={compartilhar}>Compartilhar</button>}
      <p role="status" className="esperando">Aguardando a assinatura. Esta tela avança sozinha.</p>
      <p className="nota">Quem tiver o link pode ler o documento e assinar uma vez. Ele vale até {new Date(estado.expiraEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Se fechar esta página, volte a ela pelo mesmo navegador antes desse prazo.</p>
      <div>
        <button type="button" className="botao-texto" disabled={ocupado} onClick={aoCancelar}>Cancelar o link e assinar aqui</button>
        <button type="button" className="botao-texto" disabled={ocupado} onClick={aoTrocar}>Gerar outro link</button>
      </div>
    </div>
  );
}
