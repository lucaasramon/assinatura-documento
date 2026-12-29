import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { Clarity } from "@/components/Clarity";
import { CapturaErros } from "@/components/Erros";
import { CLARITY_ID } from "@/lib/clarity";
import { site } from "@/lib/site";
import "./globals.css";

const texto = Source_Sans_3({ subsets: ["latin"], variable: "--texto", display: "swap" });
const titulo = Source_Serif_4({ subsets: ["latin"], variable: "--titulo", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: site.nome,
  applicationName: site.nome,
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#14233a", colorScheme: "light" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${texto.variable} ${titulo.variable}`}>
      <body><a href="#conteudo" className="pular">Ir para o conteúdo</a>{children}<CapturaErros />{CLARITY_ID && <Clarity />}</body>
    </html>
  );
}
