import { Publica } from "@/components/Site";
import { CLARITY_ID } from "@/lib/clarity";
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
        <li><b>Nome de quem assina.</b> Digitado por quem assina e guardado com a data, a hora e a forma da assinatura (por link ou no navegador de quem enviou). Também fica criptografado. Serve para identificar cada assinatura e para a página de registro no PDF, que é opcional.</li>
        <li><b>E-mail.</b> Informado na hora do pagamento e enviado ao Mercado Pago para gerar o Pix.</li>
        <li><b>Endereço de IP.</b> Transformado em um código irreversível para limitar abusos. Não guardamos o IP.</li>
        {CLARITY_ID && <li><b>Uso das páginas públicas.</b> Cliques, rolagem, páginas vistas, tipo de aparelho e de navegador, registrados pelo Microsoft Clarity. Não inclui as telas do documento.</li>}
      </ul>
      <h2>Por quanto tempo</h2>
      <p>O documento, os nomes e as assinaturas ficam acessíveis por {LIMITES.horasDisponivel} horas depois do envio ou do pagamento, o que vier por último. Depois disso o acesso é encerrado e tudo isso é apagado na limpeza seguinte, feita ao menos uma vez por dia. Você pode apagar tudo antes, na própria tela do documento. O registro do pagamento (e-mail, valor, data e código) é mantido para fins fiscais e de atendimento.</p>
      <h2>Cookies</h2>
      <p>Usamos um único cookie por documento, necessário para que você consiga abri-lo. Não usamos cookies de publicidade nem de rastreamento. Enquanto você posiciona as assinaturas, a posição de cada uma fica guardada na própria aba do navegador, sem nomes nem imagens, e some quando a aba é fechada.</p>
      {CLARITY_ID && <>
        <h2>Estatísticas de uso</h2>
        <p>Nas páginas públicas, como a inicial e as de ajuda, usamos o Microsoft Clarity, que registra cliques e rolagem e grava a navegação na tela. Serve para entender o que confunde e melhorar o site. Os textos da página são ocultados na gravação, e o Clarity é configurado para funcionar sem cookies.</p>
        <p>O Clarity nunca é carregado nas telas em que o documento é aberto, assinado, pago ou baixado, nem nos links de assinatura. Na página inicial, a gravação termina assim que você escolhe um arquivo. Por isso, ele não recebe documentos, nomes, assinaturas nem e-mails.</p>
      </>}
      <h2>Com quem compartilhamos</h2>
      <p>Com o Mercado Pago, que processa o pagamento{CLARITY_ID ? ", " : " e "}com os provedores de hospedagem que mantêm o site no ar{CLARITY_ID && <> e com a Microsoft, que recebe os dados de uso das páginas públicas e o endereço de IP da conexão (<a href="https://www.microsoft.com/privacy/privacystatement" rel="noopener">política da Microsoft</a>)</>}. Não vendemos dados nem lemos o conteúdo dos documentos.</p>
      <p>Se você criar um link ou QR code de assinatura, quem o tiver poderá ler o documento e assinar uma vez, sem baixar o PDF assinado. Cada link deixa de funcionar quando é usado, quando você o cancela ou quando o prazo do documento termina.</p>
      <p>Quem assina por um link mostra o nome e a assinatura a quem o criou. Os dois podem aparecer no PDF final, e as cópias já baixadas não são apagadas por nós.</p>
      <h2>Seus direitos</h2>
      <p>A Lei Geral de Proteção de Dados (Lei 13.709/2018) garante o acesso, a correção e a exclusão dos seus dados.{site.contatoEmail && <> Escreva para <a href={`mailto:${site.contatoEmail}`}>{site.contatoEmail}</a>.</>}</p>
    </article></Publica>
  );
}
