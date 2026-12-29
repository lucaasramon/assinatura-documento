import type { Metadata } from "next";
import { site } from "./site";

export const paginasPublicas = ["/", "/assinar-pdf-online", "/assinar-documento-word", "/validade-juridica", "/privacidade", "/termos"];

export function metadados(caminho: string, titulo: string, descricao: string): Metadata {
  return {
    title: { absolute: `${titulo} | ${site.nome}` },
    description: descricao,
    alternates: { canonical: caminho },
    openGraph: { title: titulo, description: descricao, url: caminho, siteName: site.nome, locale: "pt_BR", type: "website" },
    twitter: { card: "summary_large_image", title: titulo, description: descricao },
  };
}

export const trilha = (nome: string, caminho: string) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Início", item: site.url },
    { "@type": "ListItem", position: 2, name: nome, item: `${site.url}${caminho}` },
  ],
});

export interface Pergunta { p: string; r: string }
export const faqJson = (lista: Pergunta[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: lista.map(({ p, r }) => ({ "@type": "Question", name: p, acceptedAnswer: { "@type": "Answer", text: r } })),
});
