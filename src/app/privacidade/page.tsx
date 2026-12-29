import { Publica } from "@/components/Site";
import { metadados } from "@/lib/seo";
import { LIMITES, site } from "@/lib/site";

export const metadata = metadados("/privacidade", "Política de privacidade", "Quais dados são usados para assinar um documento, por quanto tempo ficam guardados e como apagar.");

export default function Pagina() {
  return (
    <Publica><article className="largura artigo">
      <h1>Política de privacidade</h1>
      <h2>O que coletamos</h2>
      <ul>
        <li><b>Documento e assinatura.</b> Usados somente para gerar o arquivo assinado. Ficam criptografados, com uma chave que depende de um código guardado no seu navegador.</li>
        <li><b>E-mail.</b> Informado na hora do pagamento e enviado ao Mercado Pago para gerar o Pix.</li>
        <li><b>Endereço de IP.</b> Transformado em um código irreversível para limitar abusos. Não guardamos o IP.</li>
      </ul>
      <h2>Por quanto tempo</h2>
      <p>O documento e a assinatura ficam acessíveis por {LIMITES.horasDisponivel} horas depois do envio ou do pagamento, o que vier por último. Depois disso o acesso é encerrado e os arquivos são apagados na limpeza seguinte, feita ao menos uma vez por dia. Você pode apagar tudo antes, na própria tela do documento. O registro do pagamento (e-mail, valor, data e código) é mantido para fins fiscais e de atendimento.</p>
      <h2>Cookies</h2>
      <p>Usamos um único cookie por documento, necessário para que você consiga abri-lo. Não usamos cookies de publicidade nem de rastreamento.</p>
      <h2>Com quem compartilhamos</h2>
      <p>Com o Mercado Pago, que processa o pagamento, e com os provedores de hospedagem que mantêm o site no ar. Não vendemos dados nem lemos o conteúdo dos documentos.</p>
      <p>Se você criar um link ou QR code de assinatura, quem o tiver poderá ler o documento e assinar uma vez. O link deixa de funcionar quando é usado, quando você o cancela ou quando o prazo do documento termina.</p>
      <h2>Seus direitos</h2>
      <p>A Lei Geral de Proteção de Dados (Lei 13.709/2018) garante o acesso, a correção e a exclusão dos seus dados.{site.contatoEmail && <> Escreva para <a href={`mailto:${site.contatoEmail}`}>{site.contatoEmail}</a>.</>}</p>
    </article></Publica>
  );
}
