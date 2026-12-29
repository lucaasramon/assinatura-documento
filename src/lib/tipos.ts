/** `assinatura` é o id de uma das assinaturas do documento. */
export interface Posicao { assinatura: string; pagina: number; x: number; y: number; largura: number }

/** Uma pessoa que já assinou. `nome` é o que ela digitou; `em` é o horário do servidor. */
export interface Assinante { id: string; nome: string; em: number; origem: "aqui" | "link" }
/** Link ativo, de uso único, para uma pessoa assinar em outro aparelho. `nome` é opcional ("" quando vazio). */
export interface ConviteAberto { id: string; codigo: string; nome: string }

export interface Estado {
  id: string;
  nome: string;
  paginas: number;
  avisos: string[];
  assinaturas: Assinante[];
  convites: ConviteAberto[];
  /** Só em desenvolvimento: IP deste computador na rede local. */
  ipRede?: string;
  pago: boolean;
  assinado: boolean;
  expiraEm: number;
  pagamento: { modo: "pix" | "teste"; copiaECola?: string; qrBase64?: string; expiraEm: number } | null;
}
