"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { chamar, enviarJson, ErroApi } from "@/lib/cliente/api";
import { PRECO_TEXTO } from "@/lib/site";
import type { Estado } from "@/lib/tipos";
import { Convite } from "./Convite";
import { Paginas } from "./Paginas";
import { Posicionar, type Marca } from "./Posicionar";
import { Quadro } from "./Quadro";

type Etapa = "desenhar" | "pagar" | "posicionar" | "baixar";
const PASSOS = ["Enviar", "Assinar", "Pagar", "Posicionar", "Baixar"];
const NUMERO: Record<Etapa, number> = { desenhar: 1, pagar: 2, posicionar: 3, baixar: 4 };
const etapaDe = (e: Estado): Etapa => (!e.temAssinatura || e.convite ? "desenhar" : !e.pago ? "pagar" : e.assinado ? "baixar" : "posicionar");
const msg = (e: unknown) => (e instanceof Error ? e.message : "Algo deu errado. Tente de novo.");

export function Fluxo({ id }: { id: string }) {
  const api = `/api/documentos/${id}`;
  const router = useRouter();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [escolhida, setEscolhida] = useState<Etapa | null>(null); // quando a pessoa volta uma etapa
  const [versao, setVersao] = useState(0);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [proporcao, setProporcao] = useState(3);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [fatal, setFatal] = useState<{ texto: string; perdido: boolean } | null>(null);

  const atualizar = useCallback(async () => {
    try {
      const novo = await chamar<Estado>(api);
      setEstado(novo);
      setFatal(null);
      return novo;
    } catch (e) {
      const status = e instanceof ErroApi ? e.status : 0;
      if (status === 404 || status === 409) setFatal({ texto: msg(e), perdido: true });
      else setFatal((f) => f ?? { texto: msg(e), perdido: false });
    }
  }, [api]);
  useEffect(() => {
    void atualizar();
  }, [atualizar]);

  const etapa = estado && (escolhida ?? etapaDe(estado));
  const assinatura = `${api}/assinatura?v=${versao}`;

  useEffect(() => { window.scrollTo(0, 0); }, [etapa]);
  useEffect(() => {
    if (etapa !== "posicionar") return;
    const i = new Image();
    i.onload = () => setProporcao(i.naturalWidth / i.naturalHeight);
    i.src = assinatura;
  }, [etapa, assinatura]);

  // Acompanha o Pix enquanto a tela de pagamento está aberta e quando a pessoa volta do app do banco.
  const aguardando = etapa === "pagar" && !!estado?.pagamento;
  useEffect(() => {
    if (!aguardando) return;
    const olhar = () => { if (!document.hidden) void atualizar(); };
    const t = setInterval(olhar, 4500);
    document.addEventListener("visibilitychange", olhar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", olhar); };
  }, [aguardando, atualizar]);

  // Com o link aberto, espera a assinatura feita no outro aparelho.
  const convidando = etapa === "desenhar" && !!estado?.convite;
  useEffect(() => {
    if (!convidando) return;
    const olhar = async () => {
      if (document.hidden) return;
      const novo = await atualizar();
      if (!novo || novo.convite) return;
      setVersao((v) => v + 1);
      setEscolhida(novo.pago && novo.temAssinatura ? "posicionar" : null);
    };
    const t = setInterval(olhar, 3000);
    document.addEventListener("visibilitychange", olhar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", olhar); };
  }, [convidando, atualizar]);

  async function agir(f: () => Promise<void>) {
    setOcupado(true);
    setErro("");
    try { await f(); } catch (e) { setErro(msg(e)); } finally { setOcupado(false); }
  }
  const salvarAssinatura = (png: Blob) => agir(async () => {
    await chamar(`${api}/assinatura`, { method: "PUT", headers: { "Content-Type": "image/png" }, body: png });
    setVersao((v) => v + 1);
    await atualizar();
    setEscolhida(estado?.pago ? "posicionar" : null);
  });
  const mudarConvite = (method: "POST" | "DELETE") => agir(async () => {
    setEstado(await chamar<Estado>(`${api}/convite`, { method }));
    setEscolhida("desenhar");
  });
  const assinar = () => agir(async () => {
    await enviarJson(`${api}/assinar`, { posicoes: marcas.map(({ pagina, x, y, largura }) => ({ pagina, x, y, largura })) });
    setVersao((v) => v + 1);
    await atualizar();
    setEscolhida(null);
  });
  const apagar = () => {
    if (!window.confirm("Apagar o documento agora? Ele não poderá ser recuperado.")) return;
    void agir(async () => { await chamar(api, { method: "DELETE" }); router.push("/"); });
  };

  if (fatal && (fatal.perdido || !estado)) return (
    <div className="painel painel-unico"><h1>{fatal.perdido ? "Documento não disponível" : "Não foi possível abrir"}</h1><p>{fatal.texto}</p>
      {fatal.perdido ? <Link className="botao" href="/#enviar">Enviar um documento</Link> : <button className="botao" onClick={() => void atualizar()}>Tentar de novo</button>}</div>
  );
  if (!estado || !etapa) return <p role="status" className="painel painel-unico">Abrindo o documento…</p>;

  return (
    <>
      <ol className="passos" aria-label="Etapas">
        {PASSOS.map((p, i) => <li key={p} className={i < NUMERO[etapa] ? "feito" : ""} aria-current={i === NUMERO[etapa] ? "step" : undefined}><span>{i + 1}</span>{p}</li>)}
      </ol>
      {etapa === "posicionar" ? (
        <Posicionar url={`${api}/arquivo?versao=base`} assinatura={assinatura} proporcao={proporcao} marcas={marcas} setMarcas={setMarcas}
          ocupado={ocupado} erro={erro} aoAssinar={assinar} aoRefazer={() => setEscolhida("desenhar")} />
      ) : (
        <div className="trabalho">
          <aside className="painel">
            {convidando && <Convite estado={estado} ocupado={ocupado} aoCancelar={() => mudarConvite("DELETE")} aoTrocar={() => mudarConvite("POST")} />}
            {etapa === "desenhar" && !convidando && <>
              <h1>Faça sua assinatura</h1>
              <p>Use o dedo na tela do celular ou o mouse no computador. Você escolhe o lugar no documento depois.</p>
              <Quadro aoConfirmar={salvarAssinatura} ocupado={ocupado} />
              {estado.temAssinatura && <button className="botao-texto" onClick={() => setEscolhida(null)}>Manter a assinatura anterior</button>}
              <div className="outro-aparelho">
                <h2>Prefere assinar em outro aparelho?</h2>
                <p>Leia um QR code com o celular ou envie um link para outra pessoa assinar.</p>
                <button className="botao botao-claro botao-largo" disabled={ocupado} onClick={() => mudarConvite("POST")}>Gerar QR code e link</button>
              </div>
            </>}
            {etapa === "pagar" && <Pagamento estado={estado} assinatura={assinatura} ocupado={ocupado} aoRefazer={() => setEscolhida("desenhar")}
              aoPagar={(dados) => agir(async () => setEstado(await enviarJson<Estado>(`${api}/pagamento`, dados)))} />}
            {etapa === "baixar" && <>
              <h1>Documento assinado</h1>
              <p>Baixe e guarde o arquivo. Ele fica disponível neste navegador até {new Date(estado.expiraEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} e depois é apagado.</p>
              <a className="botao botao-largo" href={`${api}/arquivo?versao=assinado`} download>Baixar documento assinado</a>
              <div className="painel-acoes">
                <button className="botao botao-claro" onClick={() => setEscolhida("posicionar")}>Mudar a posição da assinatura</button>
                <Link className="botao botao-claro" href="/#enviar">Assinar outro documento</Link>
                <button className="botao-texto botao-perigo" disabled={ocupado} onClick={apagar}>Apagar o documento agora</button>
              </div>
            </>}
            {erro && <p role="alert" className="erro">{erro}</p>}
            {etapa !== "baixar" && estado.avisos.map((a) => <p key={a} className="aviso">{a}</p>)}
            {etapa !== "baixar" && <button className="botao-texto botao-perigo" disabled={ocupado} onClick={apagar}>Desistir e apagar o documento</button>}
          </aside>
          <section aria-label="Prévia do documento">
            <p className="nome-arquivo">{estado.nome}</p>
            <Paginas url={`${api}/arquivo?versao=${etapa === "baixar" ? "assinado" : "base"}&v=${etapa === "baixar" ? versao : 0}`} />
          </section>
        </div>
      )}
    </>
  );
}

function Pagamento({ estado, assinatura, ocupado, aoPagar, aoRefazer }: {
  estado: Estado; assinatura: string; ocupado: boolean; aoPagar: (d: { email: string } | { simular: true }) => void; aoRefazer: () => void;
}) {
  const [email, setEmail] = useState("");
  const [copiado, setCopiado] = useState(false);
  const p = estado.pagamento;
  const enviar = (e: FormEvent) => { e.preventDefault(); aoPagar({ email }); };
  async function copiar(texto: string) {
    try { await navigator.clipboard.writeText(texto); } catch {
      const c = document.querySelector<HTMLTextAreaElement>("#codigo-pix");
      c?.select();
      document.execCommand("copy");
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 3000);
  }
  return (
    <>
      <h1>Pague {PRECO_TEXTO} para assinar</h1>
      {!p && <>
        <div className="amostra">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assinatura} alt="Sua assinatura" />
          <button className="botao-texto" onClick={aoRefazer}>Refazer</button>
        </div>
        <p>Pagamento único por Pix, só deste documento. Assim que for confirmado, você escolhe onde a assinatura fica e baixa o arquivo.</p>
        <form onSubmit={enviar}>
          <label htmlFor="email">Seu e-mail</label>
          <input id="email" type="email" required maxLength={160} autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <p className="nota">Usado apenas para identificar o pagamento no Mercado Pago.</p>
          <button className="botao botao-largo" disabled={ocupado}>{ocupado ? "Gerando o Pix…" : "Gerar código Pix"}</button>
        </form>
      </>}
      {p?.modo === "teste" && <>
        <p className="aviso">Ambiente de teste: o Mercado Pago não está configurado.</p>
        <button className="botao botao-largo" disabled={ocupado} onClick={() => aoPagar({ simular: true })}>Simular pagamento</button>
      </>}
      {p?.modo === "pix" && <div className="pix">
        <p>Abra o app do seu banco, escolha Pix e leia o código ou use o Copia e Cola.</p>
        {p.qrBase64 && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:image/png;base64,${p.qrBase64}`} alt="QR code do Pix" width={220} height={220} />
        )}
        <label htmlFor="codigo-pix">Pix Copia e Cola</label>
        <textarea id="codigo-pix" readOnly rows={3} value={p.copiaECola} onFocus={(e) => e.target.select()} />
        <button className="botao botao-largo" onClick={() => copiar(p.copiaECola!)}>{copiado ? "Código copiado" : "Copiar código Pix"}</button>
        <p role="status" className="esperando">Aguardando o pagamento. Esta tela avança sozinha.</p>
        <p className="nota">O código vale até {new Date(p.expiraEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.</p>
      </div>}
    </>
  );
}
