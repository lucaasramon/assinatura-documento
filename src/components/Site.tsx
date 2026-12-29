import Link from "next/link";
import type { ReactNode } from "react";
import { Sair } from "@/components/Sair";
import { site } from "@/lib/site";
import type { Pergunta } from "@/lib/seo";

export function Marca({ simples }: { simples?: boolean }) {
  const Ligacao = simples ? Sair : Link;
  return (
    <Ligacao href="/" className="logo" aria-label={`${site.nome}, página inicial`}>
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect width="32" height="32" rx="3" fill="#1d4482" /><path d="M7 20.5c3.5-1 7.5-9.5 9.6-9.5 2 0-2.8 9-.9 9.3 1.7.2 3.2-4.3 4.7-4.3 1.3 0 .1 3.3 1.5 3.5 1 .1 2-.9 3.1-1.9M7 25h18" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /></svg>
      {site.nome}
    </Ligacao>
  );
}

export function Topo({ simples }: { simples?: boolean }) {
  return (
    <header className="topo"><div className="largura">
      <Marca simples={simples} />
      {!simples && <nav aria-label="Principal"><Link href="/#como-funciona">Como funciona</Link><Link href="/#seguranca">Segurança</Link><Link href="/validade-juridica">Validade jurídica</Link><Link href="/#duvidas">Dúvidas</Link></nav>}
    </div></header>
  );
}

export function Rodape() {
  return (
    <footer className="rodape"><div className="largura">
      <div><strong>{site.nome}</strong><p>Assinatura eletrônica de documentos pela internet.</p>{site.contatoEmail && <p><a href={`mailto:${site.contatoEmail}`}>{site.contatoEmail}</a></p>}</div>
      <nav aria-label="Rodapé">
        <Link href="/assinar-pdf-online">Assinar PDF online</Link><Link href="/assinar-documento-word">Assinar documento do Word</Link><Link href="/validade-juridica">Validade jurídica</Link>
        <Link href="/privacidade">Privacidade</Link><Link href="/termos">Termos de uso</Link>
      </nav>
    </div></footer>
  );
}

export const Publica = ({ children }: { children: ReactNode }) => <><Topo /><main id="conteudo">{children}</main><Rodape /></>;

export const Json = ({ dados }: { dados: object }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, "\\u003c") }} />
);

export const Duvidas = ({ lista }: { lista: Pergunta[] }) => (
  <div className="duvidas">{lista.map(({ p, r }) => <details key={p}><summary>{p}</summary><p>{r}</p></details>)}</div>
);

/** Documento de exemplo da página inicial: mostra o resultado antes de qualquer explicação. */
export function DocumentoExemplo() {
  return (
    <div className="exemplo" role="img" aria-label="Exemplo de contrato de prestação de serviços com a assinatura aplicada no final">
      <div aria-hidden="true">
        <p className="exemplo-titulo">Contrato de prestação de serviços</p>
        <p>Pelo presente instrumento, as partes abaixo identificadas ajustam a prestação dos serviços descritos na cláusula primeira, pelo prazo e valor aqui definidos.</p>
        <p><b>Cláusula 1ª.</b> O contratado executará os serviços de pintura interna do imóvel indicado pelo contratante.</p>
        <p><b>Cláusula 2ª.</b> O pagamento será feito em duas parcelas iguais, no início e na entrega do serviço.</p>
        <p className="exemplo-longo"><b>Cláusula 3ª.</b> O prazo de execução é de dez dias úteis, contados da assinatura.</p>
        <div className="exemplo-assinaturas">
          <div>
            <svg viewBox="0 0 220 80" className="exemplo-traco"><path d="M12 56C26 50 44 14 54 12c9-1-14 46-6 48 7 1 15-25 23-25 6 0-5 20 2 21 6 1 9-17 16-17 6 0-3 16 3 17 8 1 12-34 21-38 7-2-10 36-4 38 6 1 10-15 17-15 5 0-1 13 4 14 7 1 11-12 18-13 8 0 1 12 8 12 12 0 26-9 50-14M30 68c50-8 110-10 168-9" /></svg>
            <span>Contratante</span>
          </div>
          <div><span>Contratado</span></div>
        </div>
      </div>
    </div>
  );
}
