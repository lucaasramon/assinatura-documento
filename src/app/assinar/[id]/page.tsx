import type { Metadata } from "next";
import { Fluxo } from "@/components/Fluxo";
import { Topo } from "@/components/Site";

export const metadata: Metadata = { title: "Assinar documento", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <><Topo simples /><main id="conteudo" className="largura fluxo"><Fluxo id={encodeURIComponent(id)} /></main></>;
}
