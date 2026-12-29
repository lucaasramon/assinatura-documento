"use client";
import { useState, type FormEvent } from "react";
import { arrumarNome, erroNoNome, quando } from "@/lib/cliente/texto";
import { LIMITES } from "@/lib/site";
import type { Estado } from "@/lib/tipos";
import { Convite } from "./Convite";

/** Cria um link para outra pessoa. O nome é opcional: serve para reconhecer o link na lista. */
export function PedirLink({ ocupado, aoPedir }: { ocupado: boolean; aoPedir: (nome: string) => void }) {
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  function enviar(e: FormEvent) {
    e.preventDefault();
    const limpo = arrumarNome(nome), falta = limpo && erroNoNome(limpo);
    setErro(falta);
    if (!falta) aoPedir(limpo);
  }
  return (
    <form onSubmit={enviar}>
      <label htmlFor="nome-convidado">Nome de quem vai assinar (opcional)</label>
      <input id="nome-convidado" type="text" maxLength={LIMITES.nomeAssinante} autoComplete="off" autoCapitalize="words" value={nome}
        aria-invalid={!!erro} aria-describedby={erro ? "erro-convidado" : undefined} onChange={(e) => { setNome(e.target.value); setErro(""); }} />
      {erro && <p id="erro-convidado" role="alert" className="erro">{erro}</p>}
      <button className="botao botao-claro botao-largo" disabled={ocupado}>Gerar QR code e link</button>
    </form>
  );
}

/** Quem já assinou, os links em aberto e o que dá para fazer a seguir. */
export function Assinaturas({ estado, imagem, ocupado, aberto, setAberto, aoContinuar, aoAssinarAqui, aoPedirLink, aoRemover, aoCancelar }: {
  estado: Estado; imagem: (id: string) => string; ocupado: boolean;
  /** Link com o QR code à mostra. Sem escolha da pessoa, abre o único que existir. */
  aberto: string | null | undefined; setAberto: (id: string | null) => void;
  aoContinuar: () => void; aoAssinarAqui: () => void; aoPedirLink: () => void; aoRemover: (id: string, nome: string) => void; aoCancelar: (id: string) => void;
}) {
  const { assinaturas, convites } = estado;
  const visivel = aberto === undefined && convites.length === 1 ? convites[0].id : aberto;
  const cheio = assinaturas.length + convites.length >= LIMITES.assinantes;
  return (
    <>
      <h1>Assinaturas</h1>
      <ul className="assinantes">
        {assinaturas.map((a) => (
          <li key={a.id}>
            <div className="assinante">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="miniatura" src={imagem(a.id)} alt={`Assinatura de ${a.nome}`} />
              <div><strong>{a.nome}</strong><span className="nota">Assinou em {quando(a.em)}</span></div>
              <button type="button" className="botao-texto botao-perigo" aria-label={`Remover assinatura de ${a.nome}`} disabled={ocupado} onClick={() => aoRemover(a.id, a.nome)}>Remover</button>
            </div>
          </li>
        ))}
        {convites.map((c, i) => {
          const nome = c.nome || `Link ${i + 1}`, mostrar = visivel === c.id;
          return (
            <li key={c.id}>
              <div className="assinante"><div><strong>{nome}</strong><span className="nota">Aguardando</span></div></div>
              <div className="assinante-acoes">
                <button type="button" className="botao-texto" aria-expanded={mostrar} aria-label={`${mostrar ? "Ocultar" : "Ver"} QR code e link: ${nome}`} onClick={() => setAberto(mostrar ? null : c.id)}>{mostrar ? "Ocultar" : "Ver"} QR code e link</button>
                <button type="button" className="botao-texto botao-perigo" aria-label={`Cancelar link: ${nome}`} disabled={ocupado} onClick={() => aoCancelar(c.id)}>Cancelar link</button>
              </div>
              {mostrar && <Convite key={c.id} estado={estado} convite={c} />}
            </li>
          );
        })}
      </ul>
      {convites.length > 0 && <p>{assinaturas.length
        ? `${convites.length > 1 ? `Há ${convites.length} links em aberto` : "Há um link em aberto"}. Você pode esperar ou continuar agora e acrescentar o que faltar depois.`
        : "Esta lista se atualiza sozinha quando alguém assinar. Para continuar, é preciso ter ao menos uma assinatura."}</p>}
      <div className="painel-acoes">
        <button type="button" className="botao botao-largo" disabled={!assinaturas.length || ocupado} onClick={aoContinuar}>Continuar</button>
        <button type="button" className="botao botao-claro" disabled={cheio || ocupado} onClick={aoAssinarAqui}>Assinar neste aparelho</button>
        <button type="button" className="botao botao-claro" disabled={cheio || ocupado} onClick={aoPedirLink}>Pedir assinatura por link</button>
      </div>
      {cheio && <p className="nota">Este documento chegou ao limite de {LIMITES.assinantes} pessoas, contando os links em aberto.</p>}
    </>
  );
}
