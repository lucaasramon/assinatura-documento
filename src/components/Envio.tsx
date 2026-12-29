"use client";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { enviarArquivo } from "@/lib/cliente/api";
import { pararClarity } from "@/lib/cliente/clarity";
import { ACEITOS, preparar } from "@/lib/cliente/preparar";
import { LIMITES } from "@/lib/site";

type Fase = { t: "parado" } | { t: "ocupado"; texto: string; fracao?: number } | { t: "erro"; texto: string };

export function Envio() {
  const campo = useRef<HTMLInputElement>(null);
  const [fase, setFase] = useState<Fase>({ t: "parado" });
  const [sobre, setSobre] = useState(false);
  const ocupado = fase.t === "ocupado";

  // Soltar o arquivo fora da caixa faria o navegador sair da página.
  useEffect(() => {
    const segurar = (e: globalThis.DragEvent) => e.preventDefault();
    window.addEventListener("dragover", segurar);
    window.addEventListener("drop", segurar);
    // Ao voltar da tela do documento, o navegador pode restaurar esta página ainda em "Verificando…".
    const voltou = (e: PageTransitionEvent) => { if (e.persisted) setFase({ t: "parado" }); };
    window.addEventListener("pageshow", voltou);
    return () => { window.removeEventListener("dragover", segurar); window.removeEventListener("drop", segurar); window.removeEventListener("pageshow", voltou); };
  }, []);

  async function receber(lista: FileList | null) {
    const arquivo = lista?.[0];
    if (!arquivo || ocupado) return;
    pararClarity(); // a partir daqui a página lida com o documento: nada mais é gravado
    try {
      setFase({ t: "ocupado", texto: "Preparando o documento…" });
      const pronto = await preparar(arquivo);
      setFase({ t: "ocupado", texto: "Enviando…", fracao: 0 });
      const id = await enviarArquivo(pronto, (f) =>
        setFase(f < 1 ? { t: "ocupado", texto: "Enviando…", fracao: f } : { t: "ocupado", texto: "Verificando a segurança do arquivo…", fracao: 1 }));
      // Navegação completa, e não router.push: nenhum script desta página pode seguir vivo na tela do documento.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- navegação completa de propósito
      window.location.assign(`/assinar/${id}`);
    } catch (e) {
      setFase({ t: "erro", texto: e instanceof Error ? e.message : "Não foi possível enviar. Tente de novo." });
    } finally {
      if (campo.current) campo.current.value = "";
    }
  }

  const soltar = (e: DragEvent) => { e.preventDefault(); setSobre(false); void receber(e.dataTransfer.files); };

  return (
    <div id="enviar" data-clarity-mask="true" className={`envio${sobre ? " envio-sobre" : ""}`} onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)} onDrop={soltar}>
      <input ref={campo} id="arquivo" type="file" accept={ACEITOS} className="oculto" disabled={ocupado} onChange={(e) => void receber(e.target.files)} />
      {ocupado ? (
        <div role="status" className="envio-status">
          <strong>{fase.texto}</strong>
          <progress max={1} value={fase.fracao} aria-label={fase.texto} />
        </div>
      ) : (
        <>
          <label htmlFor="arquivo" className="botao botao-grande">Escolher documento</label>
          <p className="so-mouse">ou arraste o arquivo até aqui</p>
        </>
      )}
      {fase.t === "erro" && <p role="alert" className="erro">{fase.texto}</p>}
      <p className="nota">PDF, Word (.docx), texto ou foto, com até {LIMITES.arquivoBytes / 1048576} MB</p>
    </div>
  );
}
