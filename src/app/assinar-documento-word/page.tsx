import Link from "next/link";
import { Envio } from "@/components/Envio";
import { Duvidas, Json, Publica } from "@/components/Site";
import { faqJson, metadados, trilha, type Pergunta } from "@/lib/seo";
import { PRECO_TEXTO } from "@/lib/site";

export const metadata = metadados("/assinar-documento-word", "Assinar documento do Word online", `Envie um arquivo .docx, assine com o dedo ou o mouse e receba um PDF assinado por ${PRECO_TEXTO}. Sem imprimir, escanear ou criar conta.`);
const duvidas: Pergunta[] = [
  { p: "O arquivo assinado volta em Word?", r: "Não. Ele é entregue em PDF, que mantém a aparência igual em qualquer aparelho e não é alterado sem querer." },
  { p: "A formatação pode mudar?", r: "Em documentos simples, a conversão fica fiel. Fontes incomuns, tabelas complexas e caixas de texto podem sair diferentes. Você vê a prévia completa antes de pagar. Se algo mudar, salve como PDF no próprio Word e envie o PDF." },
  { p: "Aceita arquivo .doc antigo?", r: "O formato .doc, anterior a 2007, não é aceito. Abra o arquivo no Word ou no Google Docs e salve como PDF ou .docx." },
];

export default function Pagina() {
  return (
    <Publica>
      <article className="largura artigo">
        <h1>Assinar documento do Word online</h1>
        <p className="chamada">Envie o .docx como ele está. Convertemos para PDF, você confere a prévia e assina.</p>
        <Envio />
        <h2>O que acontece com o arquivo do Word</h2>
        <p>A conversão para PDF é feita no seu próprio navegador. O arquivo .docx original não sai do seu aparelho: só a versão convertida é enviada para receber a assinatura.</p>
        <h2>Para a melhor qualidade</h2>
        <p>Se você tem o Word instalado, salve o documento como PDF por ele (Arquivo, Salvar como, PDF) e envie o PDF. Assim a diagramação é exatamente a original e o texto continua selecionável.</p>
        <h2>Dúvidas sobre Word</h2>
        <Duvidas lista={duvidas} />
        <p>Já tem o PDF? Veja <Link href="/assinar-pdf-online">como assinar PDF online</Link>.</p>
      </article>
      <Json dados={trilha("Assinar documento do Word", "/assinar-documento-word")} /><Json dados={faqJson(duvidas)} />
    </Publica>
  );
}
