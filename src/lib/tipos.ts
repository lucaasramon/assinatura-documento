export interface Posicao { pagina: number; x: number; y: number; largura: number }

export interface Estado {
  id: string;
  nome: string;
  paginas: number;
  avisos: string[];
  temAssinatura: boolean;
  pago: boolean;
  assinado: boolean;
  expiraEm: number;
  /** Link ativo para assinar em outro aparelho. `ipRede` só vem em desenvolvimento. */
  convite: { codigo: string; ipRede?: string } | null;
  pagamento: { modo: "pix" | "teste"; copiaECola?: string; qrBase64?: string; expiraEm: number } | null;
}
