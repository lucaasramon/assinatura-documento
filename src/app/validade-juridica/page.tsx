import Link from "next/link";
import { Json, Publica } from "@/components/Site";
import { metadados, trilha } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = metadados("/validade-juridica", "Assinatura eletrônica tem validade jurídica?", "Entenda a diferença entre assinatura eletrônica simples, avançada e qualificada (ICP-Brasil), o que diz a Lei 14.063/2020 e qual usar em cada documento.");

export default function Pagina() {
  return (
    <Publica>
      <article className="largura artigo">
        <h1>Assinatura eletrônica tem validade jurídica?</h1>
        <p className="chamada">Sim, a lei brasileira reconhece assinaturas eletrônicas. O que muda é o nível de prova que cada tipo oferece.</p>
        <h2>Os três tipos previstos em lei</h2>
        <p>A <a href="https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2020/lei/l14063.htm" rel="noopener">Lei 14.063/2020</a> classifica as assinaturas eletrônicas assim:</p>
        <div className="tabela"><table>
          <thead><tr><th>Tipo</th><th>Como funciona</th><th>Exemplo</th></tr></thead>
          <tbody>
            <tr><th>Simples</th><td>Permite identificar quem assina e associa dados a quem assina.</td><td>Assinatura desenhada na tela, como a do {site.nome}</td></tr>
            <tr><th>Avançada</th><td>Usa certificado fora da ICP-Brasil ou outro meio que comprove a autoria e detecte alterações.</td><td>Assinatura da conta gov.br</td></tr>
            <tr><th>Qualificada</th><td>Usa certificado digital ICP-Brasil.</td><td>e-CPF e e-CNPJ</td></tr>
          </tbody>
        </table></div>
        <h2>E entre particulares?</h2>
        <p>A <a href="https://www.planalto.gov.br/ccivil_03/mpv/antigas_2001/2200-2.htm" rel="noopener">Medida Provisória 2.200-2/2001</a>, no artigo 10, § 2º, admite outros meios de comprovar autoria e integridade de documentos eletrônicos, desde que aceitos pelas partes. Por isso, em contratos do dia a dia, o importante é que os dois lados concordem com a forma de assinar.</p>
        <h2>Quando não usar uma assinatura simples</h2>
        <ul><li>Escrituras e transferência de imóveis.</li><li>Documentos que pedem firma reconhecida em cartório.</li><li>Atos em que a lei ou o órgão público exige assinatura avançada ou qualificada.</li><li>Acordos de valor alto ou com risco de disputa, em que uma prova mais forte de autoria compensa.</li></ul>
        <h2>O que o registro de assinaturas mostra</h2>
        <p>O PDF assinado aqui pode ter no final uma página chamada Registro de assinaturas. Ela ajuda a demonstrar:</p>
        <ul><li>O nome que cada pessoa informou ao assinar.</li><li>A data e a hora de cada assinatura, no horário de Brasília.</li><li>Se a pessoa assinou por link ou no navegador de quem enviou.</li><li>O código (SHA-256) do documento como foi refeito por este site, antes das assinaturas. Ele não é igual ao código do arquivo original que foi enviado.</li></ul>
        <p>O registro não prova a identidade de quem assinou: o nome é digitado pela própria pessoa e nós não o verificamos. Ele também não é um certificado digital, não impede que o PDF seja alterado depois e não muda o tipo da assinatura, que continua sendo simples.</p>
        <h2>Como reforçar a prova</h2>
        <ul><li>Mantenha a página de registro no PDF.</li><li>Mande o link de assinatura diretamente para a pessoa e confirme com ela que foi ela quem assinou.</li><li>Inclua no contrato uma cláusula em que as partes aceitam a assinatura eletrônica.</li><li>Envie o documento assinado pelo e-mail ou telefone que a outra parte já conhece.</li><li>Guarde as mensagens em que o documento foi enviado e aceito.</li></ul>
        <p className="aviso">Este texto é informativo e não substitui a orientação de um advogado. Antes de assinar, confirme com quem vai receber o documento se a assinatura eletrônica simples é aceita.</p>
        <p><Link className="botao" href="/#enviar">Assinar um documento</Link></p>
      </article>
      <Json dados={trilha("Validade jurídica", "/validade-juridica")} />
    </Publica>
  );
}
