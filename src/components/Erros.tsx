"use client";
import { useEffect } from "react";
import { eRuido, reportarErro } from "@/lib/cliente/erros";

/** Captura erros soltos e promessas rejeitadas em qualquer página. */
export function CapturaErros() {
  useEffect(() => {
    const aoErro = (e: ErrorEvent) => {
      if (!eRuido(e.message, e.filename)) reportarErro("janela", e.error ?? e.message, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : undefined);
    };
    const aoRejeitar = ({ reason: r }: PromiseRejectionEvent) => {
      // Requisições canceladas ao trocar de tela não são erro.
      if ((r instanceof DOMException && r.name === "AbortError") || eRuido(r instanceof Error ? r.message : String(r ?? ""))) return;
      reportarErro("promessa", r);
    };
    window.addEventListener("error", aoErro);
    window.addEventListener("unhandledrejection", aoRejeitar);
    return () => { window.removeEventListener("error", aoErro); window.removeEventListener("unhandledrejection", aoRejeitar); };
  }, []);
  return null;
}

export function TelaErro({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // Com digest, o erro veio do servidor e já foi avisado por instrumentation.ts.
    if (!(typeof error === "object" && error !== null && "digest" in error && error.digest)) reportarErro("tela", error);
  }, [error]);
  return (
    <main id="conteudo" className="painel painel-unico">
      <h1>Algo não saiu como deveria</h1>
      <p>O problema já foi registrado. Tente de novo em instantes.</p>
      <button className="botao" onClick={() => retry()}>Tentar de novo</button>
    </main>
  );
}
