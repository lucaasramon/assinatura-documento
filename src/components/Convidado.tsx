"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { chamar, ErroApi } from "@/lib/cliente/api";
import { useFocoNaTela } from "@/lib/cliente/foco";
import { msg } from "@/lib/cliente/texto";
import { Paginas } from "./Paginas";
import { QuadroComNome } from "./QuadroComNome";

const observarHash = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };

/** `para` é o nome que quem enviou deu a esta pessoa, ou "". */
interface Convidada { nome: string; expiraEm: number; para: string }

/** Tela de quem abriu o link ou leu o QR code: lê o documento, escreve o nome e desenha a assinatura. Não vê pagamento nem baixa o arquivo. */
export function Convidado({ id }: { id: string }) {
  const api = `/api/convites/${id}`;
  // O código vem depois do "#": essa parte do endereço não é enviada ao servidor nem aparece em registros de acesso.
  const codigo = useSyncExternalStore(observarHash, () => window.location.hash.slice(1), () => null);
  const [doc, setDoc] = useState<Convidada | null>(null);
  const [falha, setFalha] = useState<{ texto: string; definitiva: boolean; talvez?: boolean } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [enviada, setEnviada] = useState(false);
  const incerto = useRef<string | null>(null); // código cujo envio falhou sem sabermos se o servidor recebeu
  useFocoNaTela(enviada ? "enviada" : falha ? "falha" : doc && codigo ? "assinar" : null);

  useEffect(() => {
    if (codigo === null) return;
    let vivo = true;
    (async () => {
      try {
        const r = await chamar<Convidada>(api, { headers: { "X-Convite": encodeURIComponent(codigo) } });
        if (!vivo) return;
        setDoc(r);
        setFalha(null);
      } catch (e) {
        if (vivo) setFalha({ texto: msg(e), definitiva: e instanceof ErroApi && e.status === 404 });
      }
    })();
    return () => { vivo = false; };
  }, [api, codigo, tentativa]);

  async function enviar(png: Blob, nome: string) {
    setOcupado(true);
    setErro("");
    try {
      await chamar(`${api}/assinatura`, { method: "PUT", headers: { "Content-Type": "image/png", "X-Convite": codigo!, "X-Nome": encodeURIComponent(nome) }, body: png });
      setEnviada(true);
    } catch (e) {
      const status = e instanceof ErroApi ? e.status : 0;
      if (status === 0 || status >= 500) incerto.current = codigo;
      if (status === 404) {
        // O link pode ter sido usado por esta própria pessoa: em uma tentativa que falhou, ou porque o navegador reenviou o pedido sozinho.
        const talvez = incerto.current === codigo;
        setFalha({ texto: talvez ? "Sua assinatura pode já ter sido recebida. Confirme com quem enviou o link." : `${msg(e)} Se foi você quem acabou de assinar, sua assinatura pode já ter sido recebida: confirme com quem enviou o link.`, definitiva: true, talvez });
      } else setErro(msg(e));
    } finally { setOcupado(false); }
  }

  if (enviada) return (
    <div className="painel painel-unico" role="status"><h1>Assinatura enviada</h1>
      <p>Você já pode fechar esta página. Quem enviou o documento vai colocar a assinatura no lugar certo e baixar o arquivo assinado.</p>
      <p>Se precisar de uma cópia, peça a essa pessoa.</p></div>
  );
  if (falha) return (
    <div className="painel painel-unico"><h1>{falha.talvez ? "Não foi possível confirmar o envio" : falha.definitiva ? "Link não disponível" : "Não foi possível abrir"}</h1><p>{falha.texto}</p>
      {!falha.definitiva && <button className="botao" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</button>}</div>
  );
  if (!doc || !codigo) return <p role="status" className="painel painel-unico">Abrindo o documento…</p>;
  return (
    <div className="trabalho">
      <aside className="painel">
        <h1>Faça sua assinatura</h1>
        <p>Leia o <a href={`#${codigo}`} onClick={(e) => { e.preventDefault(); document.querySelector("#documento")?.scrollIntoView(); }}>documento</a> antes de assinar. Depois escreva seu nome e desenhe com o dedo ou com o mouse. A assinatura só pode ser enviada uma vez.</p>
        <QuadroComNome key={doc.para} inicial={doc.para} aoConfirmar={enviar} ocupado={ocupado} textoBotao="Enviar assinatura" />
        {erro && <p role="alert" className="erro">{erro}</p>}
        <p className="nota">Sua assinatura será aplicada neste documento por quem enviou o link. Seu nome e a data e hora também podem aparecer nele.</p>
      </aside>
      <section id="documento" aria-label="Documento">
        <p className="nome-arquivo">{doc.nome}</p>
        <Paginas url={`${api}/arquivo`} convite={codigo} />
      </section>
    </div>
  );
}
