"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { chamar, enviarJson, ErroApi } from "@/lib/cliente/api";
import { focarTitulo, useFocoNaTela } from "@/lib/cliente/foco";
import { apagarRascunho, guardarRascunho, lerRascunho } from "@/lib/cliente/rascunho";
import { juntar, msg, quando } from "@/lib/cliente/texto";
import { PRECO_TEXTO } from "@/lib/site";
import type { Estado } from "@/lib/tipos";
import { Assinaturas, PedirLink } from "./Assinaturas";
import { Paginas } from "./Paginas";
import { Posicionar, type Marca } from "./Posicionar";
import { QuadroComNome } from "./QuadroComNome";
import { Sair } from "./Sair";

type Etapa = "desenhar" | "pagar" | "posicionar" | "baixar";
const PASSOS = ["Enviar", "Assinar", "Pagar", "Posicionar", "Baixar"];
const NUMERO: Record<Etapa, number> = { desenhar: 1, pagar: 2, posicionar: 3, baixar: 4 };
/** Onde retomar ao abrir a página. */
const etapaInicial = (e: Estado): Etapa => (!e.assinaturas.length || e.convites.length ? "desenhar" : !e.pago ? "pagar" : e.assinado ? "baixar" : "posicionar");
/** A etapa pedida, ou a mais próxima que o documento permite. É assim que a tela avança quando o Pix é confirmado. */
function etapaPossivel(e: Estado, pedida: Etapa): Etapa {
  if (!e.assinaturas.length || pedida === "desenhar") return "desenhar";
  if (!e.pago) return "pagar";
  return pedida === "baixar" && e.assinado ? "baixar" : "posicionar";
}

export function Fluxo({ id }: { id: string }) {
  const api = `/api/documentos/${id}`;
  const [estado, setEstado] = useState<Estado | null>(null);
  const [escolhida, setEscolhida] = useState<Etapa | null>(null);
  const [modo, setModo] = useState<"painel" | "desenhar" | "link">("painel"); // dentro da etapa Assinar
  const [aberto, setAberto] = useState<string | null>();
  const [versao, setVersao] = useState(0);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [proporcoes, setProporcoes] = useState<Record<string, number>>({});
  const [registro, setRegistro] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [fatal, setFatal] = useState<{ texto: string; perdido: boolean } | null>(null);
  // Cada pedido ganha um número. Resposta mais velha que a última aplicada é descartada.
  const pedido = useRef(0);
  const aplicado = useRef(0);
  const anterior = useRef<Estado | null>(null);
  const agindo = useRef(false);

  const aplicar = useCallback((novo: Estado, numero = ++pedido.current) => {
    const antes = anterior.current;
    aplicado.current = numero;
    anterior.current = novo;
    setEstado(novo);
    setFatal(null);
    setEscolhida((e) => e ?? etapaInicial(novo));
    const rascunho = antes ? null : lerRascunho(id);
    if (rascunho) setRegistro(rascunho.registro);
    setMarcas((l) => (rascunho?.marcas ?? l).filter((m) => m.pagina < novo.paginas && novo.assinaturas.some((a) => a.id === m.assinatura)));
    const chegaram = antes ? novo.assinaturas.filter((a) => a.origem === "link" && !antes.assinaturas.some((b) => b.id === a.id)) : [];
    if (chegaram.length) setAviso(`${juntar(chegaram.map((a) => a.nome))} ${chegaram.length > 1 ? "assinaram" : "assinou"} o documento.`);
  }, [id]);
  const atualizar = useCallback(async () => {
    const numero = ++pedido.current;
    try {
      const novo = await chamar<Estado>(api);
      if (numero > aplicado.current) aplicar(novo, numero);
    } catch (e) {
      if (numero < aplicado.current) return;
      const status = e instanceof ErroApi ? e.status : 0;
      if (status === 404 || status === 409) {
        apagarRascunho(id);
        setFatal({ texto: msg(e), perdido: true });
      } else setFatal((f) => f ?? { texto: msg(e), perdido: false });
    }
  }, [api, id, aplicar]);
  useEffect(() => {
    void atualizar();
  }, [atualizar]);

  const etapa = estado && escolhida && etapaPossivel(estado, escolhida);
  const vazio = !!estado && !estado.assinaturas.length && !estado.convites.length;
  const tela = vazio ? "inicio" : modo;
  const imagem = (aid: string) => `${api}/assinaturas/${aid}`;

  const carregado = !!estado;
  useEffect(() => { if (carregado) guardarRascunho(id, { marcas, registro }); }, [carregado, id, marcas, registro]);
  useFocoNaTela(fatal && (fatal.perdido || !estado) ? "falha" : etapa && (etapa === "desenhar" ? tela : etapa));
  const ids = estado?.assinaturas.map((a) => a.id).join(" ") ?? "";
  useEffect(() => {
    for (const aid of ids.split(" ").filter(Boolean)) {
      const i = new Image();
      i.onload = () => setProporcoes((p) => ({ ...p, [aid]: i.naturalWidth / i.naturalHeight }));
      i.src = `${api}/assinaturas/${aid}`;
    }
  }, [api, ids]);

  // Acompanha o Pix na tela de pagamento e, com links em aberto, as assinaturas feitas em outros aparelhos.
  const intervalo = etapa === "pagar" && estado?.pagamento ? 4500 : etapa === "desenhar" && estado?.convites.length ? 3000 : 0;
  useEffect(() => {
    if (!intervalo) return;
    const olhar = () => { if (!document.hidden && !agindo.current) void atualizar(); };
    const t = setInterval(olhar, intervalo);
    document.addEventListener("visibilitychange", olhar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", olhar); };
  }, [intervalo, atualizar]);

  async function agir(f: () => Promise<void>) {
    agindo.current = true;
    setOcupado(true);
    setErro("");
    setAviso("");
    try { await f(); } catch (e) {
      setErro(msg(e));
      // A lista na tela pode estar velha: por exemplo, o link cancelado acabou de ser usado.
      if (e instanceof ErroApi && (e.status === 404 || e.status === 409)) void atualizar();
    } finally {
      agindo.current = false;
      setOcupado(false);
    }
  }
  const abrir = (m: typeof modo) => { setModo(m); setErro(""); };
  const verAssinaturas = () => { abrir("painel"); setEscolhida("desenhar"); void atualizar(); };
  const continuar = () => { setErro(""); setAviso(""); setEscolhida(estado?.pago ? "posicionar" : "pagar"); };

  const salvarAssinatura = (png: Blob, nome: string) => agir(async () => {
    const novo = await chamar<Estado>(`${api}/assinaturas`, { method: "POST", headers: { "Content-Type": "image/png", "X-Nome": encodeURIComponent(nome) }, body: png });
    aplicar(novo);
    setModo("painel");
    // Quem assina sozinho segue direto. Com mais gente, a lista mostra quem falta.
    setEscolhida(novo.assinaturas.length > 1 || novo.convites.length ? "desenhar" : novo.pago ? "posicionar" : "pagar");
  });
  /** Remove um item da lista. O botão clicado some com ele, então o foco vai para o título. */
  const tirar = async (url: string) => {
    aplicar(await chamar<Estado>(url, { method: "DELETE" }));
    requestAnimationFrame(focarTitulo);
  };
  const removerAssinatura = (aid: string, nome: string) => {
    if (!window.confirm(`Remover a assinatura de ${nome}? Será preciso assinar de novo para colocá-la no documento.`)) return;
    void agir(() => tirar(imagem(aid)));
  };
  const pedirLink = (nome: string) => agir(async () => {
    const antes = estado?.convites ?? [];
    const novo = await enviarJson<Estado>(`${api}/convites`, { nome });
    aplicar(novo);
    setAberto(novo.convites.find((c) => !antes.some((a) => a.id === c.id))?.id);
    setModo("painel");
    setEscolhida("desenhar");
  });
  const cancelarLink = (cid: string) => agir(() => tirar(`${api}/convites/${cid}`));
  const assinar = () => agir(async () => {
    await enviarJson(`${api}/assinar`, { posicoes: marcas.map(({ assinatura, pagina, x, y, largura }) => ({ assinatura, pagina, x, y, largura })), registro });
    aplicar(await chamar<Estado>(api));
    setVersao((v) => v + 1);
    setEscolhida("baixar");
  });
  const apagar = () => {
    if (!window.confirm("Apagar o documento agora? Ele não poderá ser recuperado.")) return;
    void agir(async () => {
      await chamar(api, { method: "DELETE" });
      apagarRascunho(id);
      aplicado.current = Infinity; // nenhuma consulta pendente mostra "não disponível" durante a saída
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- navegação completa de propósito
      window.location.assign("/"); // navegação completa: ver Sair.tsx
    });
  };

  if (fatal && (fatal.perdido || !estado)) return (
    <div className="painel painel-unico"><h1>{fatal.perdido ? "Documento não disponível" : "Não foi possível abrir"}</h1><p>{fatal.texto}</p>
      {fatal.perdido ? <Sair className="botao" href="/#enviar">Enviar um documento</Sair> : <button className="botao" onClick={() => void atualizar()}>Tentar de novo</button>}</div>
  );
  if (!estado || !etapa) return <p role="status" className="painel painel-unico">Abrindo o documento…</p>;

  return (
    <>
      <ol className="passos" aria-label="Etapas">
        {PASSOS.map((p, i) => <li key={p} className={i < NUMERO[etapa] ? "feito" : ""} aria-current={i === NUMERO[etapa] ? "step" : undefined}><span>{i + 1}</span>{p}</li>)}
      </ol>
      {etapa === "posicionar" ? (
        <Posicionar url={`${api}/arquivo?versao=base`} assinaturas={estado.assinaturas.map((a) => ({ id: a.id, nome: a.nome, imagem: imagem(a.id), proporcao: proporcoes[a.id] ?? 3 }))}
          marcas={marcas} setMarcas={setMarcas} registro={registro} setRegistro={setRegistro} ocupado={ocupado} erro={erro} aoAssinar={assinar} aoVerAssinaturas={verAssinaturas} />
      ) : (
        <div className="trabalho">
          <aside key={`${etapa} ${tela}`} className="painel">
            {etapa === "desenhar" && <p role="status" className="chegou">{aviso}</p>}
            {etapa === "desenhar" && (tela === "inicio" || tela === "desenhar") && <>
              <h1>Faça sua assinatura</h1>
              <p>Use o dedo na tela do celular ou o mouse no computador. Você escolhe o lugar no documento depois.</p>
              <QuadroComNome aoConfirmar={salvarAssinatura} ocupado={ocupado} />
            </>}
            {etapa === "desenhar" && tela === "inicio" && <div className="outro-aparelho">
              <h2>Outra pessoa ou outro aparelho?</h2>
              <p>Leia um QR code com o celular ou envie um link para quem vai assinar.</p>
              <PedirLink ocupado={ocupado} aoPedir={pedirLink} />
            </div>}
            {etapa === "desenhar" && tela === "link" && <>
              <h1>Pedir assinatura por link</h1>
              <p>Cada link serve para uma pessoa assinar uma vez, no aparelho dela.</p>
              <PedirLink ocupado={ocupado} aoPedir={pedirLink} />
            </>}
            {etapa === "desenhar" && (tela === "desenhar" || tela === "link") && <button type="button" className="botao-texto" disabled={ocupado} onClick={() => abrir("painel")}>Voltar para as assinaturas</button>}
            {etapa === "desenhar" && tela === "painel" && <>
              <Assinaturas estado={estado} imagem={imagem} ocupado={ocupado} aberto={aberto} setAberto={setAberto} aoContinuar={continuar}
                aoAssinarAqui={() => abrir("desenhar")} aoPedirLink={() => abrir("link")} aoRemover={removerAssinatura} aoCancelar={cancelarLink} />
              {estado.assinado && <button type="button" className="botao-texto" onClick={() => setEscolhida("baixar")}>Voltar para o documento assinado</button>}
            </>}
            {etapa === "pagar" && <Pagamento estado={estado} imagem={imagem} ocupado={ocupado} aoVerAssinaturas={verAssinaturas}
              aoPagar={(dados) => agir(async () => setEstado(await enviarJson<Estado>(`${api}/pagamento`, dados)))} />}
            {etapa === "baixar" && <>
              <h1>Documento assinado</h1>
              <p>Baixe e guarde o arquivo. Ele fica disponível neste navegador até {quando(estado.expiraEm)} e depois é apagado.</p>
              {estado.convites.length > 0 && <p className="nota">Ainda há link em aberto. Quem assinar por ele só entra no documento depois que você colocar a assinatura e assinar de novo.</p>}
              <a className="botao botao-largo" href={`${api}/arquivo?versao=assinado`} download>Baixar documento assinado</a>
              <div className="painel-acoes">
                <button className="botao botao-claro" onClick={() => setEscolhida("posicionar")}>Mudar a posição das assinaturas</button>
                <button className="botao botao-claro" onClick={verAssinaturas}>Acrescentar ou mudar assinaturas</button>
                <Sair className="botao botao-claro" href="/#enviar">Assinar outro documento</Sair>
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

function Pagamento({ estado, imagem, ocupado, aoPagar, aoVerAssinaturas }: {
  estado: Estado; imagem: (id: string) => string; ocupado: boolean; aoPagar: (d: { email: string } | { simular: true }) => void; aoVerAssinaturas: () => void;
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
        <ul className="assinantes">
          {estado.assinaturas.map((a) => (
            <li key={a.id} className="assinante">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="miniatura" src={imagem(a.id)} alt={`Assinatura de ${a.nome}`} /><strong>{a.nome}</strong>
            </li>
          ))}
        </ul>
        <p>Pagamento único por Pix, só deste documento. Assim que for confirmado, você escolhe onde cada assinatura fica e baixa o arquivo.</p>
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
      <button type="button" className="botao-texto" disabled={ocupado} onClick={aoVerAssinaturas}>Acrescentar ou mudar assinaturas</button>
    </>
  );
}
