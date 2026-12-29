import Link from "next/link";
import { Publica } from "@/components/Site";
import { metadados } from "@/lib/seo";
import { LIMITES, PRECO_TEXTO, site } from "@/lib/site";

export const metadata = metadados("/termos", "Termos de uso", "Regras de uso do serviço de assinatura eletrônica de documentos.");

export default function Pagina() {
  return (
    <Publica><article className="largura artigo">
      <h1>Termos de uso</h1>
      <h2>O serviço</h2>
      <p>O {site.nome} aplica em um documento as assinaturas desenhadas por você e por quem você convidar, e entrega o resultado em PDF. Trata-se de assinatura eletrônica simples, sem certificado digital ICP-Brasil. Veja <Link href="/validade-juridica">quando ela é adequada</Link>.</p>
      <h2>Assinatura de outras pessoas</h2>
      <p>Um documento aceita até {LIMITES.assinantes} pessoas, no mesmo aparelho ou cada uma por um link ou QR code próprio, que vale para uma assinatura. O convidado não paga nem cria conta: ele pode ler o documento e assinar, mas não baixa o PDF assinado. Cabe a quem enviou entregar uma cópia.</p>
      <p>O nome é digitado por quem assina. Nós não verificamos a identidade de ninguém.</p>
      <h2>Preço e pagamento</h2>
      <p>O serviço custa {PRECO_TEXTO} por documento, qualquer que seja o número de assinaturas, pago por quem enviou, por Pix pelo Mercado Pago antes da aplicação das assinaturas. Você confere a prévia do documento antes de pagar.</p>
      <h2>Prazo para baixar</h2>
      <p>O documento assinado fica disponível por {LIMITES.horasDisponivel} horas após o pagamento, no mesmo navegador em que foi enviado. Depois disso ele é apagado e não pode ser recuperado. Guarde uma cópia.</p>
      <h2>Suas responsabilidades</h2>
      <ul><li>Assinar apenas em seu próprio nome ou com autorização.</li><li>Ter autorização das pessoas envolvidas para enviar o documento e os dados delas.</li><li>Mandar cada link somente à pessoa que deve assinar.</li><li>Conferir quem assinou antes de usar o documento.</li><li>Não enviar arquivos maliciosos, ilegais ou que violem direitos de outras pessoas.</li><li>Confirmar com quem vai receber o documento se este tipo de assinatura é aceito.</li></ul>
      {site.contatoEmail && <><h2>Contato</h2><p><a href={`mailto:${site.contatoEmail}`}>{site.contatoEmail}</a></p></>}
    </article></Publica>
  );
}
