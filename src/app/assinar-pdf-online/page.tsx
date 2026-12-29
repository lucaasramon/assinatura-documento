import Link from "next/link";
import { Envio } from "@/components/Envio";
import { Duvidas, Json, Publica } from "@/components/Site";
import { faqJson, metadados, trilha, type Pergunta } from "@/lib/seo";
import { LIMITES, PRECO_TEXTO } from "@/lib/site";

export const metadata = metadados("/assinar-pdf-online", "Assinar PDF online pelo celular ou computador", `Coloque sua assinatura em um PDF sem imprimir nem instalar programa. Assine com o dedo ou o mouse e baixe na hora por ${PRECO_TEXTO}.`);
const duvidas: Pergunta[] = [
  { p: "Posso assinar todas as páginas do PDF?", r: "Sim. Depois de colocar a primeira assinatura, use a opção de repetir em todas as páginas. O preço não muda." },
  { p: "Mais de uma pessoa pode assinar o mesmo PDF?", r: `Sim, até ${LIMITES.assinantes} pessoas, no mesmo aparelho ou cada uma por um link ou QR code próprio. O preço é por documento, e só quem envia paga.` },
  { p: "Por que meu PDF foi recusado?", r: "PDFs com senha, programas embutidos, arquivos anexados ou camadas ocultas não são aceitos por segurança. Na maioria dos casos, basta abrir o arquivo, escolher Imprimir e depois Salvar como PDF, e enviar a nova cópia." },
  { p: "O PDF perde qualidade?", r: "Não. As páginas são mantidas como estão, com o texto selecionável, e a assinatura é aplicada por cima." },
  { p: "E se o PDF já tiver uma assinatura com certificado?", r: "A imagem dela continua visível, mas a verificação do certificado deixa de funcionar no arquivo novo. Nesse caso, peça para assinar primeiro aqui e aplicar o certificado depois." },
];

export default function Pagina() {
  return (
    <Publica>
      <article className="largura artigo">
        <h1>Assinar PDF online</h1>
        <p className="chamada">Envie o PDF, desenhe a assinatura e escolha a página e o lugar em que ela deve ficar.</p>
        <Envio />
        <h2>Passo a passo</h2>
        <ol><li>Escolha o PDF, com até {LIMITES.arquivoBytes / 1048576} MB e {LIMITES.paginas} páginas.</li><li>Desenhe a assinatura com o dedo ou com o mouse, em azul ou preto.</li><li>Pague {PRECO_TEXTO} por Pix.</li><li>Clique no ponto do documento em que a assinatura deve ficar e ajuste o tamanho.</li><li>Baixe o PDF assinado e envie a quem precisa dele.</li></ol>
        <h2>Contratos com várias páginas</h2>
        <p>É comum pedir rubrica em todas as folhas de um contrato. Coloque a assinatura uma vez, no canto da página, e repita nas demais com um clique. Depois ajuste ou remova as que não quiser.</p>
        <h2>Dúvidas sobre PDF</h2>
        <Duvidas lista={duvidas} />
        <p>Seu arquivo está no Word? Veja <Link href="/assinar-documento-word">como assinar documento do Word</Link>.</p>
      </article>
      <Json dados={trilha("Assinar PDF online", "/assinar-pdf-online")} /><Json dados={faqJson(duvidas)} />
    </Publica>
  );
}
