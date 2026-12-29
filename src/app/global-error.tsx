"use client";
import { TelaErro } from "@/components/Erros";
import "./globals.css";

/** Erro no layout raiz: substitui o layout inteiro, por isso tem <html> e <body> próprios. */
export default function ErroGlobal(props: { error: unknown; retry: () => void }) {
  return <html lang="pt-BR"><body><TelaErro {...props} /></body></html>;
}
