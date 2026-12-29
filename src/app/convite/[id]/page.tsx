import type { Metadata } from "next";
import { Convidado } from "@/components/Convidado";
import { Topo } from "@/components/Site";

export const metadata: Metadata = {
  title: "Assinar documento", description: "Abra o link para ler o documento e fazer sua assinatura.",
  robots: { index: false, follow: false }, referrer: "no-referrer",
};

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <><Topo simples /><main id="conteudo" className="largura fluxo"><Convidado id={encodeURIComponent(id)} /></main></>;
}
