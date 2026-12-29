"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { PAGINAS_CLARITY } from "@/lib/clarity";
import { carregarClarity, pararClarity } from "@/lib/cliente/clarity";

/** Estatísticas de uso, só nas páginas públicas. As telas do documento são sempre abertas com navegação completa, sem este script. */
export function Clarity() {
  const caminho = usePathname();
  useEffect(() => {
    if (PAGINAS_CLARITY.includes(caminho)) carregarClarity();
    else pararClarity();
  }, [caminho]);
  return null;
}
