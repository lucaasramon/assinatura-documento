import "server-only";
import { createHash } from "node:crypto";
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, StandardFonts } from "pdf-lib";
import type { Assinante } from "@/lib/tipos";

/** Página "Registro de assinaturas", no fim do PDF assinado: quem assinou, quando e em quais páginas. */
export interface NoRegistro { pessoa: Assinante; imagem: PDFImage; paginas: Set<number> }

const [L, A] = [595.28, 841.89]; // A4
const MARGEM = 50, RODAPE = 60, LARGURA = L - 2 * MARGEM;
const CAIXA = { l: 130, a: 56 };
const PRETO = rgb(0.1, 0.12, 0.16), CINZA = rgb(0.38, 0.41, 0.47), LINHA = rgb(0.85, 0.87, 0.9);
const ORIGEM = { aqui: "No navegador de quem enviou", link: "Por link de assinatura" };
const SEM_DECOMPOSICAO: Record<string, string> = { Ł: "L", ł: "l", Đ: "D", đ: "d", Ħ: "H", ħ: "h", ı: "i" };

const formato = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" });
export const dataHora = (em: number) => `${formato.format(em).replace(", ", " às ")} (horário de Brasília)`;

/** "1 a 3, 5": junta páginas seguidas. */
export function resumirPaginas(indices: Iterable<number>) {
  const faixas: [number, number][] = [];
  for (const i of [...indices].sort((a, b) => a - b)) {
    const ultima = faixas.at(-1);
    if (ultima && i + 1 === ultima[1] + 1) ultima[1] = i + 1;
    else faixas.push([i + 1, i + 1]);
  }
  return faixas.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a} a ${b}`)).join(", ");
}

/** As fontes padrão do PDF só têm letras latinas: tira o acento que faltar e troca o resto por "?". */
function imprimivel(texto: string, aceitos: Set<number>) {
  return Array.from(texto.normalize("NFC"), (c) => {
    if (aceitos.has(c.codePointAt(0)!)) return c;
    const simples = SEM_DECOMPOSICAO[c] ?? c.normalize("NFD").replace(/\p{M}/gu, "");
    return simples && [...simples].every((s) => aceitos.has(s.codePointAt(0)!)) ? simples : "?";
  }).join("");
}

/** Quebra por palavras; palavra maior que a linha é quebrada por letras. */
function quebrar(texto: string, fonte: PDFFont, tamanho: number, max: number) {
  const cabe = (t: string) => fonte.widthOfTextAtSize(t, tamanho) <= max;
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of texto.split(" ")) {
    if (cabe(atual ? `${atual} ${palavra}` : palavra)) { atual = atual ? `${atual} ${palavra}` : palavra; continue; }
    if (atual) linhas.push(atual);
    atual = "";
    for (const c of palavra) {
      if (!cabe(atual + c)) { linhas.push(atual); atual = ""; }
      atual += c;
    }
  }
  return [...linhas, atual];
}

export async function acrescentarRegistro(doc: PDFDocument, base: Uint8Array, nomeDocumento: string, itens: NoRegistro[]) {
  const [normal, negrito] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const aceitos = new Set(normal.getCharacterSet());
  const paginas: PDFPage[] = [];
  let pagina!: PDFPage, y = 0;

  type Texto = { linhas: string[]; fonte: PDFFont; tamanho: number; cor: typeof PRETO };
  const preparar = (texto: string, tamanho: number, max = LARGURA, fonte = normal, cor = PRETO): Texto =>
    ({ linhas: quebrar(imprimivel(texto, aceitos), fonte, tamanho, max), fonte, tamanho, cor });
  const altura = (blocos: Texto[]) => blocos.reduce((s, b) => s + b.linhas.length * b.tamanho * 1.4, 0);
  const escrever = (blocos: Texto[], x: number, topo: number) => {
    for (const { linhas, fonte, tamanho, cor } of blocos)
      for (const linha of linhas) {
        pagina.drawText(linha, { x, y: topo - tamanho, size: tamanho, font: fonte, color: cor });
        topo -= tamanho * 1.4;
      }
  };
  const novaPagina = () => {
    pagina = doc.addPage([L, A]);
    paginas.push(pagina);
    y = A - MARGEM;
    const titulo = [preparar(paginas.length > 1 ? "Registro de assinaturas (continuação)" : "Registro de assinaturas", paginas.length > 1 ? 12 : 18, LARGURA, negrito)];
    escrever(titulo, MARGEM, y);
    y -= altura(titulo) + 10;
  };
  const reservar = (a: number) => { if (y - a < RODAPE) novaPagina(); };
  const paragrafo = (blocos: Texto[], depois = 10) => {
    reservar(altura(blocos));
    escrever(blocos, MARGEM, y);
    y -= altura(blocos) + depois;
  };

  novaPagina();
  paragrafo([preparar("Documento", 9, LARGURA, normal, CINZA), preparar(nomeDocumento, 12, LARGURA, negrito)]);

  const xTexto = MARGEM + CAIXA.l + 16;
  for (const { pessoa, imagem, paginas: usadas } of itens) {
    const max = LARGURA - CAIXA.l - 16;
    const textos = [
      preparar(pessoa.nome, 12, max, negrito),
      preparar(`Assinou em ${dataHora(pessoa.em)}`, 9.5, max),
      preparar(ORIGEM[pessoa.origem], 9.5, max),
      preparar(`${usadas.size > 1 ? "Aparece nas páginas" : "Aparece na página"} ${resumirPaginas(usadas)}`, 9.5, max),
    ];
    const a = Math.max(altura(textos), CAIXA.a);
    reservar(a + 24);
    pagina.drawLine({ start: { x: MARGEM, y }, end: { x: L - MARGEM, y }, thickness: 0.7, color: LINHA });
    y -= 12;
    const escala = Math.min(CAIXA.l / imagem.width, CAIXA.a / imagem.height);
    const [l, h] = [imagem.width * escala, imagem.height * escala];
    pagina.drawImage(imagem, { x: MARGEM + (CAIXA.l - l) / 2, y: y - (CAIXA.a + h) / 2, width: l, height: h });
    escrever(textos, xTexto, y);
    y -= a + 12;
  }

  const perdeu = [nomeDocumento, ...itens.map((i) => i.pessoa.nome)].some((t) => [...imprimivel(t, aceitos)].filter((c) => c === "?").length > [...t].filter((c) => c === "?").length);
  const notas = [
    "Os nomes foram informados por quem assinou e não tiveram a identidade verificada.",
    "Assinatura eletrônica simples (Lei 14.063/2020), sem certificado ICP-Brasil.",
    ...(perdeu ? ["Letras que esta página não consegue mostrar aparecem como \"?\"."] : []),
  ].map((t) => preparar(t, 9, LARGURA, normal, CINZA));
  const codigo = [
    preparar("Código SHA-256 do documento como foi refeito por este site, antes das assinaturas. Não é o código do arquivo original enviado, que é diferente.", 9, LARGURA, normal, CINZA),
    preparar(createHash("sha256").update(base).digest("hex"), 10),
  ];
  reservar(altura(codigo) + altura(notas) + 32);
  pagina.drawLine({ start: { x: MARGEM, y }, end: { x: L - MARGEM, y }, thickness: 0.7, color: LINHA });
  y -= 12;
  paragrafo(codigo);
  paragrafo(notas);

  paginas.forEach((p, i) => p.drawText(`Registro de assinaturas, página ${i + 1} de ${paginas.length}`, { x: MARGEM, y: 36, size: 8, font: normal, color: CINZA }));
}
