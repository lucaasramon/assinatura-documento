import Link from "next/link";
import { Envio } from "@/components/Envio";
import { DocumentoExemplo, Duvidas, Json, Publica } from "@/components/Site";
import { faqJson, metadados, type Pergunta } from "@/lib/seo";
import { LIMITES, PRECO_CENTAVOS, PRECO_TEXTO, site } from "@/lib/site";

const descricao = `Assine PDF, Word ou foto de documento pela internet, com o dedo ou o mouse. Sem cadastro e sem mensalidade: ${PRECO_TEXTO} por documento, no Pix.`;
export const metadata = metadados("/", `Assinar documento online por ${PRECO_TEXTO}, sem cadastro`, descricao);

const duvidas: Pergunta[] = [
  { p: "Como assinar um documento pela internet?", r: "Envie o arquivo, desenhe sua assinatura com o dedo ou com o mouse, pague por Pix, escolha o lugar da assinatura no documento e baixe o PDF assinado." },
  { p: "Quanto custa?", r: `${PRECO_TEXTO} por documento, pago uma única vez por Pix. O valor é o mesmo para uma ou várias assinaturas no mesmo arquivo, de uma ou mais pessoas, e só quem envia paga. Não há mensalidade.` },
  { p: "Preciso criar uma conta?", r: "Não. Pedimos apenas um e-mail na hora de gerar o Pix, para identificar o pagamento." },
  { p: "Quais arquivos posso enviar?", r: `PDF, Word (.docx), texto (.txt) e imagens (JPG, PNG, WebP e fotos do iPhone), com até ${LIMITES.arquivoBytes / 1048576} MB e ${LIMITES.paginas} páginas. Outros formatos podem ser salvos como PDF no programa de origem.` },
  { p: "A assinatura tem validade jurídica?", r: "Ela é uma assinatura eletrônica simples, prevista na Lei 14.063/2020, e serve para acordos entre particulares quando as partes a aceitam. Não é uma assinatura com certificado digital ICP-Brasil nem substitui o reconhecimento de firma em cartório quando ele é exigido." },
  { p: "É a mesma coisa que assinatura digital?", r: "No dia a dia, as pessoas chamam de assinatura digital qualquer assinatura feita pela internet. Na lei, o termo costuma indicar a assinatura com certificado digital. Aqui você faz uma assinatura eletrônica desenhada à mão, sem certificado." },
  { p: "O que acontece com o meu documento?", r: `Ele fica guardado com criptografia e só abre no navegador em que foi enviado ou, se você criar um link de assinatura, para quem tiver esse link enquanto ele valer. O acesso termina ${LIMITES.horasDisponivel} horas depois do pagamento, e em seguida o arquivo é apagado, junto com os nomes e as assinaturas. Você também pode apagar na hora.` },
  { p: "Posso assinar pelo celular?", r: "Sim. No celular ou tablet você assina com o dedo ou com a caneta do aparelho, direto no navegador, sem instalar nada." },
  { p: "Posso enviar o documento no computador e assinar no celular?", r: "Sim. Na etapa da assinatura, gere o QR code e leia com a câmera do celular. A assinatura feita no celular aparece no computador em poucos segundos." },
  { p: "Outra pessoa pode assinar a distância?", r: "Sim. Gere o link na etapa da assinatura e envie para ela. A pessoa lê o documento e assina no aparelho dela, sem pagar nem criar conta. O link vale para uma assinatura, e só você paga, posiciona as assinaturas e baixa o PDF assinado. Se ela precisar de uma cópia, envie o arquivo depois." },
  { p: "Várias pessoas podem assinar o mesmo documento?", r: `Sim, até ${LIMITES.assinantes} pessoas por documento, pelo mesmo preço. Elas podem assinar no mesmo aparelho ou cada uma no seu, com um link ou QR code próprio. Cada pessoa digita o nome ao assinar.` },
  { p: "O PDF mostra quem assinou e quando?", r: "Sim, se você mantiver marcada a opção de incluir a página Registro de assinaturas. Ela traz o nome informado, a data e a hora de cada assinatura, no horário de Brasília. O nome é digitado pela própria pessoa, e nós não verificamos a identidade dela." },
];

const app = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: site.nome,
  url: site.url,
  description: descricao,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Qualquer navegador",
  inLanguage: "pt-BR",
  offers: { "@type": "Offer", price: (PRECO_CENTAVOS / 100).toFixed(2), priceCurrency: "BRL" },
};

export default function Inicio() {
  return (
    <Publica>
      <section className="abertura"><div className="largura abertura-grade">
        <div>
          <h1>Assine seu documento pela internet</h1>
          <p className="chamada">Assinatura digital feita à mão: envie o arquivo, assine com o dedo ou com o mouse e baixe o documento assinado. Sem imprimir e sem criar conta.</p>
          <Envio />
          <p className="preco-linha"><strong>{PRECO_TEXTO}</strong> por documento, no Pix. Você só paga depois de fazer a assinatura.</p>
        </div>
        <DocumentoExemplo />
      </div></section>

      <section id="como-funciona" className="secao"><div className="largura">
        <h2>Como funciona</h2>
        <ol className="etapas">
          <li><h3>Envie o documento</h3><p>PDF, Word, texto ou uma foto do papel. O arquivo passa por uma verificação de segurança.</p></li>
          <li><h3>Faça sua assinatura</h3><p>Desenhe no quadro com o dedo, no celular, ou com o mouse, no computador. Outras pessoas também podem assinar, no mesmo aparelho ou no delas, por QR code ou link.</p></li>
          <li><h3>Pague {PRECO_TEXTO}</h3><p>Por Pix, processado pelo Mercado Pago. A confirmação leva poucos segundos.</p></li>
          <li><h3>Posicione e baixe</h3><p>Coloque cada assinatura no lugar certo, ajuste o tamanho e baixe o PDF assinado.</p></li>
        </ol>
      </div></section>

      <section id="seguranca" className="secao secao-faixa"><div className="largura duas-colunas">
        <div><h2>Segurança do seu arquivo</h2><p>Documentos têm dados pessoais e arquivos podem carregar vírus. O sistema trata os dois problemas.</p></div>
        <dl className="fatos">
          <div><dt>Verificação do conteúdo</dt><dd>O tipo do arquivo é conferido pelo conteúdo, não pelo nome. PDFs com programas, anexos ou ações automáticas são recusados.</dd></div>
          <div><dt>Arquivo reconstruído</dt><dd>O que você envia é refeito do zero, só com as páginas visíveis. O original é descartado.</dd></div>
          <div><dt>Criptografia individual</dt><dd>Cada documento tem a própria chave, e parte dela existe só no seu navegador.</dd></div>
          <div><dt>Prazo curto</dt><dd>O acesso termina em {LIMITES.horasDisponivel} horas e o arquivo é apagado em seguida. Se preferir, apague na hora.</dd></div>
        </dl>
      </div></section>

      <section className="secao"><div className="largura duas-colunas">
        <div><h2>Quando usar esta assinatura</h2><p>Ela é uma assinatura eletrônica simples. Atende a maior parte dos acordos do dia a dia, mas não todos.</p><p><Link href="/validade-juridica">Entenda a validade jurídica</Link></p></div>
        <div className="comparar">
          <div><h3>Costuma ser aceita</h3><ul><li>Contratos de prestação de serviços</li><li>Orçamentos, propostas e recibos</li><li>Autorizações e declarações</li><li>Acordos entre particulares</li></ul></div>
          <div><h3>Pede outro tipo de assinatura</h3><ul><li>Venda de imóveis e escrituras</li><li>Atos com firma reconhecida em cartório</li><li>Documentos que exigem certificado ICP-Brasil</li></ul></div>
        </div>
      </div></section>

      <section id="duvidas" className="secao secao-faixa"><div className="largura duas-colunas">
        <h2>Dúvidas frequentes</h2>
        <Duvidas lista={duvidas} />
      </div></section>

      <section className="secao final"><div className="largura"><h2>Pronto para assinar?</h2><Link href="/#enviar" className="botao botao-grande">Escolher documento</Link></div></section>
      <Json dados={app} /><Json dados={faqJson(duvidas)} />
    </Publica>
  );
}
