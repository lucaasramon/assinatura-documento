"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { chamar, ErroApi } from "@/lib/cliente/api";
import { Paginas } from "./Paginas";
import { Quadro } from "./Quadro";

const observarHash = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };
const msg = (e: unknown) => (e instanceof Error ? e.message : "Algo deu errado. Tente de novo.");

/** Tela de quem abriu o link ou leu o QR code: lê o documento e desenha a assinatura. Não vê pagamento nem baixa o arquivo. */
export function Convidado({ id }: { id: string }) {
  const api = `/api/convites/${id}`;
  // O código vem depois do "#": essa parte do endereço não é enviada ao servidor nem aparece em registros de acesso.
  const codigo = useSyncExternalStore(observarHash, () => window.location.hash.slice(1), () => null);
  const [doc, setDoc] = useState<{ nome: string; expiraEm: number } | null>(null);
  const [falha, setFalha] = useState<{ texto: string; definitiva: boolean } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [enviada, setEnviada] = useState(false);

  useEffect(() => {
    if (codigo === null) return;
    let vivo = true;
    (async () => {
      try {
        const r = await chamar<{ nome: string; expiraEm: number }>(api, { headers: { "X-Convite": encodeURIComponent(codigo) } });
        if (!vivo) return;
        setDoc(r);
        setFalha(null);
      } catch (e) {
        if (vivo) setFalha({ texto: msg(e), definitiva: e instanceof ErroApi && e.status === 404 });
      }
    })();
    return () => { vivo = false; };
  }, [api, codigo, tentativa]);

  async function enviar(png: Blob) {
    setOcupado(true);
    setErro("");
    try {
      await chamar(`${api}/assinatura`, { method: "PUT", headers: { "Content-Type": "image/png", "X-Convite": codigo! }, body: png });
      setEnviada(true);
      window.scrollTo(0, 0);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 404) setFalha({ texto: e.message, definitiva: true });
      else setErro(msg(e));
    } finally { setOcupado(false); }
  }

  if (enviada) return (
    <div className="painel painel-unico" role="status"><h1>Assinatura enviada</h1>
      <p>Você já pode fechar esta página. Quem enviou o documento vai colocar a assinatura no lugar certo e baixar o arquivo assinado.</p>
      <p>Se precisar de uma cópia, peça a essa pessoa.</p></div>
  );
  if (falha) return (
    <div className="painel painel-unico"><h1>{falha.definitiva ? "Link não disponível" : "Não foi possível abrir"}</h1><p>{falha.texto}</p>
      {!falha.definitiva && <button className="botao" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</button>}</div>
  );
  if (!doc || !codigo) return <p role="status" className="painel painel-unico">Abrindo o documento…</p>;
  return (
    <div className="trabalho">
      <aside className="painel">
        <h1>Faça sua assinatura</h1>
        <p>Leia o <a href={`#${codigo}`} onClick={(e) => { e.preventDefault(); document.querySelector("#documento")?.scrollIntoView(); }}>documento</a> antes de assinar. Depois desenhe com o dedo ou com o mouse. A assinatura só pode ser enviada uma vez.</p>
        <Quadro aoConfirmar={enviar} ocupado={ocupado} textoBotao="Enviar assinatura" />
        {erro && <p role="alert" className="erro">{erro}</p>}
        <p className="nota">Sua assinatura será aplicada neste documento por quem enviou o link.</p>
      </aside>
      <section id="documento" aria-label="Documento">
        <p className="nome-arquivo">{doc.nome}</p>
        <Paginas url={`${api}/arquivo`} convite={codigo} />
      </section>
    </div>
  );
}
