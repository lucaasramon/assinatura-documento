import { LIMITES } from "@/lib/site";

export interface Preparado { nome: string; tipo: "pdf" | "imagem"; dados: Blob }

export const ACEITOS = ".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/*";
const MB = LIMITES.arquivoBytes / 1048576;

/**
 * O servidor só recebe PDF ou imagem. Word e texto são convertidos aqui, no navegador, dentro de um quadro
 * isolado em que scripts não rodam: o arquivo original (com macros, se tiver) nem sai do aparelho.
 */
export async function preparar(arquivo: File): Promise<Preparado> {
  const ext = arquivo.name.split(".").pop()?.toLowerCase() ?? "";
  const nome = arquivo.name;
  if (arquivo.size < 20) throw new Error("Este arquivo está vazio.");
  if (arquivo.size > LIMITES.arquivoBytes * (arquivo.type.startsWith("image/") ? 3 : 1))
    throw new Error(`O arquivo tem ${(arquivo.size / 1048576).toFixed(1).replace(".", ",")} MB. O limite é de ${MB} MB.`);

  const inicio = new Uint8Array(await arquivo.slice(0, 5).arrayBuffer());
  const ehPdf = String.fromCharCode(...inicio) === "%PDF-";
  if (ehPdf) return { nome, tipo: "pdf", dados: arquivo };
  if (ext === "pdf") throw new Error("Este arquivo tem nome de PDF, mas não é um PDF.");
  if (ext === "docx") return { nome, tipo: "pdf", dados: await converter(arquivo, "docx") };
  if (ext === "txt") return { nome, tipo: "pdf", dados: await converter(arquivo, "txt") };
  if (arquivo.type.startsWith("image/") && ext !== "svg" || ["heic", "heif"].includes(ext)) return { nome, tipo: "imagem", dados: await prepararImagem(arquivo, ext) };
  if (["doc", "odt", "rtf", "xls", "xlsx", "ppt", "pptx", "docm", "ods", "odp", "pages"].includes(ext))
    throw new Error(`Arquivos .${ext} precisam ser salvos como PDF antes. No programa em que você o abre, use Arquivo > Salvar como > PDF.`);
  throw new Error("Este tipo de arquivo não é aceito por segurança. Envie PDF, Word (.docx), texto (.txt) ou imagem.");
}

async function prepararImagem(arquivo: File, ext: string) {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(arquivo);
  } catch {
    throw new Error(["heic", "heif"].includes(ext)
      ? "Este navegador não abre fotos HEIC. Envie pelo próprio iPhone ou converta a foto para JPG."
      : "Não foi possível abrir esta imagem. Ela pode estar danificada.");
  }
  const maior = Math.max(bmp.width, bmp.height);
  if (/^image\/(jpeg|png|webp)$/.test(arquivo.type) && maior <= 3000 && arquivo.size < 6 * 1048576) return arquivo;
  const f = Math.min(1, 3000 / maior);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * f);
  c.height = Math.round(bmp.height * f);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return paraJpeg(c, 0.9);
}

const paraJpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error("Não foi possível processar a imagem."))), "image/jpeg", q));

const ESCALA = 2;

async function converter(arquivo: File, tipo: "docx" | "txt"): Promise<Blob> {
  const quadro = document.createElement("iframe");
  quadro.setAttribute("sandbox", "allow-same-origin"); // sem allow-scripts: nada do documento é executado
  quadro.setAttribute("aria-hidden", "true");
  quadro.setAttribute("data-clarity-mask", "true"); // reforço: o Clarity já foi encerrado antes de chegar aqui
  quadro.tabIndex = -1;
  quadro.style.cssText = "position:fixed;left:-20000px;top:0;width:1300px;height:1800px;border:0";
  quadro.srcdoc = "<!doctype html><meta charset=utf-8><body style='margin:0;background:#fff'></body>";
  const carregou = new Promise((ok) => quadro.addEventListener("load", ok, { once: true }));
  document.body.append(quadro);
  try {
    await carregou;
    const doc = quadro.contentDocument!;
    if (tipo === "docx") {
      const { renderAsync } = await import("docx-preview");
      try {
        await renderAsync(await arquivo.arrayBuffer(), doc.body, doc.head, {
          inWrapper: false, useBase64URL: true, ignoreLastRenderedPageBreak: false, renderAltChunks: false, renderComments: false,
        });
      } catch (e) {
        console.error(e);
        throw new Error("Não foi possível ler este arquivo do Word. Salve-o como PDF e envie o PDF.");
      }
    } else {
      const bytes = await arquivo.arrayBuffer();
      let texto: string;
      try { texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { texto = new TextDecoder("windows-1252").decode(bytes); }
      if (texto.includes("\0")) throw new Error("Este arquivo não é um texto comum.");
      const s = doc.createElement("section");
      s.style.cssText = "box-sizing:border-box;width:794px;min-height:1123px;padding:76px;font:15px/1.5 Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;color:#000;background:#fff";
      s.textContent = texto;
      doc.body.append(s);
    }
    await doc.fonts?.ready;
    await Promise.all([...doc.images].map((i) => i.decode().catch(() => undefined)));
    const secoes = [...doc.querySelectorAll<HTMLElement>("section")];
    if (!secoes.length) throw new Error("O documento parece estar vazio.");
    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    for (const s of secoes) await fotografar(s, async (canvas, l, a) => {
      if (pdf.getPageCount() >= LIMITES.paginas) throw new Error(`O documento passa do limite de ${LIMITES.paginas} páginas.`);
      const img = await pdf.embedJpg(await (await paraJpeg(canvas, 0.88)).arrayBuffer());
      const p = pdf.addPage([l * 0.75, a * 0.75]);
      p.drawImage(img, { x: 0, y: 0, width: l * 0.75, height: a * 0.75 });
    });
    const saida = new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
    if (saida.size > LIMITES.arquivoBytes) throw new Error(`O documento convertido passou de ${MB} MB. Salve-o como PDF e envie o PDF.`);
    return saida;
  } finally {
    quadro.remove();
  }
}

/** Divide uma seção em páginas, cortando sempre em uma faixa sem texto. */
async function fotografar(secao: HTMLElement, emitir: (c: HTMLCanvasElement, largura: number, altura: number) => Promise<void>) {
  const { default: html2canvas } = await import("html2canvas-pro");
  const estilo = secao.ownerDocument.defaultView!.getComputedStyle(secao);
  const largura = Math.ceil(secao.offsetWidth);
  const total = secao.offsetHeight;
  const pagina = Math.round(parseFloat(estilo.minHeight)) || Math.round(largura * 1.4142);
  const topo = parseFloat(estilo.paddingTop) || 0;
  const base = parseFloat(estilo.paddingBottom) || 0;
  let y = 0;
  do {
    const recuo = y ? topo : 0;
    const ultima = y + (pagina - recuo) >= total - 2;
    const util = Math.max(100, ultima ? Math.min(total - y, pagina - recuo) : pagina - recuo - base);
    const foto = await html2canvas(secao, { y, width: largura, height: util, scale: ESCALA, backgroundColor: "#ffffff", logging: false });
    const corte = ultima ? foto.height : linhaLivre(foto);
    const folha = secao.ownerDocument.createElement("canvas");
    folha.width = largura * ESCALA;
    folha.height = pagina * ESCALA;
    const g = folha.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, folha.width, folha.height);
    g.drawImage(foto, 0, 0, foto.width, corte, 0, recuo * ESCALA, foto.width, corte);
    await emitir(folha, largura, pagina);
    y += corte / ESCALA;
    if (ultima) break;
  } while (y < total - 2);
}

/** Sobe a partir do fim até achar a linha de pontos com menos variação (espaço entre linhas de texto). */
function linhaLivre(c: HTMLCanvasElement) {
  const inicio = Math.floor(c.height * 0.7);
  const { data } = c.getContext("2d")!.getImageData(0, inicio, c.width, c.height - inicio);
  let melhor = c.height, menor = Infinity;
  for (let l = c.height - inicio - 1; l >= 0; l--) {
    let trocas = 0;
    for (let x = 4; x < c.width * 4; x += 4) if (Math.abs(data[l * c.width * 4 + x] - data[l * c.width * 4 + x - 4]) > 24) trocas++;
    if (trocas < menor) { menor = trocas; melhor = inicio + l; }
    if (!trocas) break;
  }
  return melhor;
}
