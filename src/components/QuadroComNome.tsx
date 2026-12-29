"use client";
import { useRef, useState } from "react";
import { arrumarNome, erroNoNome } from "@/lib/cliente/texto";
import { LIMITES } from "@/lib/site";
import { Quadro } from "./Quadro";

/** Nome de quem assina e o quadro. Se faltar o nome, o desenho continua no lugar. */
export function QuadroComNome({ inicial = "", aoConfirmar, ocupado, textoBotao }: {
  inicial?: string; aoConfirmar: (png: Blob, nome: string) => void; ocupado: boolean; textoBotao?: string;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState(inicial);
  const [erro, setErro] = useState("");
  function confirmar(png: Blob) {
    const limpo = arrumarNome(nome), falta = erroNoNome(limpo);
    setErro(falta);
    if (falta) campo.current?.focus();
    else aoConfirmar(png, limpo);
  }
  return (
    <>
      <div className="campo">
        <label htmlFor="nome-assinante">Seu nome completo</label>
        <input ref={campo} id="nome-assinante" type="text" required maxLength={LIMITES.nomeAssinante} autoComplete="name" autoCapitalize="words" value={nome}
          aria-invalid={!!erro} aria-describedby={erro ? "erro-nome" : undefined} onChange={(e) => { setNome(e.target.value); setErro(""); }} />
        {erro && <p id="erro-nome" role="alert" className="erro">{erro}</p>}
      </div>
      <Quadro aoConfirmar={confirmar} ocupado={ocupado} textoBotao={textoBotao} />
    </>
  );
}
