import "server-only";
import { inflateSync, constants } from "node:zlib";
import {
  concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState, degrees,
  PDFArray, PDFDict, PDFDocument, PDFDropdown, PDFFont, PDFForm,
  PDFName, PDFNumber, PDFObject, PDFOptionList, PDFPage, PDFRef, PDFStream, PDFTextField,
} from "pdf-lib";
import sharp, { type OutputInfo } from "sharp";
import { LIMITES } from "@/lib/site";
import type { Assinante, Posicao } from "@/lib/tipos";
import { ErroPublico } from "./erro";
import { comTetos, suspeito } from "./pdf-seguro";
import { acrescentarRegistro, type NoRegistro } from "./registro";

/**
 * Inspeção e reconstrução. O arquivo recebido NUNCA é guardado como veio nem devolvido a ninguém:
 *  1. o tipo é decidido pelo conteúdo (primeiros bytes), não pelo nome;
 *  2. PDFs com programa embutido, anexos ou ações automáticas são recusados;
 *  3. o que passa é reconstruído em um PDF novo, só com as páginas visíveis;
 *  4. imagens são decodificadas e regravadas ponto a ponto, o que descarta qualquer dado escondido.
 */
export interface Resultado { pdf: Uint8Array; paginas: number; avisos: string[] }

const COMO_RESOLVER = "Abra o arquivo, escolha Imprimir > Salvar como PDF e envie o novo arquivo.";
const n = (s: string) => PDFName.of(s);

export async function inspecionar(bytes: Buffer, tipo: "pdf" | "imagem"): Promise<Resultado> {
  const ehPdf = bytes.subarray(0, 5).toString("latin1") === "%PDF-";
  if (tipo === "pdf") {
    if (!ehPdf) throw new ErroPublico("Este arquivo não é um PDF de verdade, embora o nome indique isso.", 422);
    return reconstruirPdf(bytes);
  }
  return imagemParaPdf(bytes);
}

// ------------------------------------------------------------------ imagens

const assinaturaDeImagem = (b: Buffer) =>
  b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "jpeg"
  : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "png"
  : b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" ? "webp"
  : null;

async function abrirImagem(bytes: Buffer, maxPixels: number) {
  const formato = assinaturaDeImagem(bytes);
  if (!formato) throw new ErroPublico("Este arquivo não é uma imagem JPG, PNG ou WebP válida.", 422);
  const img = sharp(bytes, { limitInputPixels: maxPixels, failOn: "error" });
  const meta = await img.metadata();
  if (meta.format !== formato) throw new Error("formato divergente");
  return img;
}

async function imagemParaPdf(bytes: Buffer): Promise<Resultado> {
  let jpeg: { data: Buffer; info: OutputInfo };
  try {
    const img = await abrirImagem(bytes, 60_000_000);
    jpeg = await img.rotate().resize(3000, 3000, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).toColourspace("srgb").jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
  } catch (e) {
    if (e instanceof ErroPublico) throw e;
    throw new ErroPublico("A imagem está danificada ou é grande demais.", 422);
  }
  const doc = await PDFDocument.create();
  const { width, height } = jpeg.info;
  const escala = Math.min(595 / Math.min(width, height), 842 / Math.max(width, height));
  const pagina = doc.addPage([width * escala, height * escala]);
  pagina.drawImage(await doc.embedJpg(jpeg.data), { x: 0, y: 0, width: width * escala, height: height * escala });
  return { pdf: await doc.save(), paginas: 1, avisos: [] };
}

/** Regrava o desenho da assinatura como PNG limpo e recorta as sobras transparentes. */
export async function limparAssinatura(bytes: Buffer) {
  try {
    if (assinaturaDeImagem(bytes) !== "png") throw new Error("não é png");
    const { data, info } = await (await abrirImagem(bytes, 8_000_000))
      .resize(1600, 800, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let visiveis = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 40) visiveis++;
    if (visiveis < 60) throw new ErroPublico("A assinatura está vazia. Desenhe no quadro antes de continuar.", 422);
    return await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  } catch (e) {
    if (e instanceof ErroPublico) throw e;
    throw new ErroPublico("Não foi possível ler a assinatura. Desenhe novamente.", 422);
  }
}

// ------------------------------------------------------------------ PDF

/**
 * Um PDF pequeno pode conter blocos que, descompactados, ocupam gigabytes e derrubam o servidor. O leitor de PDF
 * descompacta os blocos de estrutura (ObjStm e XRef) ao abrir. Esta medição recusa cedo os casos comuns; quem garante o
 * teto, escrito o arquivo como for, é `comTetos` (pdf-seguro.ts).
 */
export function medirEstrutura(bytes: Buffer, teto = 60 * 1024 * 1024) {
  const texto = bytes.toString("latin1");
  let total = 0;
  let anterior = 0;
  for (const m of texto.matchAll(/(?<!end)stream(\r\n|\n|\r)/g)) {
    const trecho = texto.slice(anterior, m.index).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    anterior = m.index + m[0].length;
    if (!/\/(ObjStm|XRef)(?![A-Za-z0-9])/.test(trecho)) continue;
    // O dicionário fica no fim do trecho; antes dele podem existir dados do bloco anterior.
    const dic = trecho.slice(Math.max(0, trecho.lastIndexOf("endstream")));
    const filtros = dic.match(/\/[A-Za-z0-9]+Decode\b/g) ?? [];
    if (!filtros.length && !/\/Filter/.test(dic)) { total += bytes.length; }
    else {
      if (filtros.length !== 1 || filtros[0] !== "/FlateDecode") throw new ErroPublico(`A estrutura deste PDF não é aceita por segurança. ${COMO_RESOLVER}`, 422);
      try {
        total += inflateSync(bytes.subarray(anterior), { maxOutputLength: teto, finishFlush: constants.Z_SYNC_FLUSH }).length;
      } catch {
        throw new ErroPublico(`Este PDF está danificado ou foi montado de forma suspeita. ${COMO_RESOLVER}`, 422);
      }
    }
    if (total > teto + bytes.length * 4) throw new ErroPublico("Este PDF foi montado de forma suspeita e não pode ser aberto com segurança.", 422);
  }
}

/** Percorre todos os objetos do arquivo, inclusive os que nenhum leitor mostraria. */
function* dicionarios(doc: PDFDocument): Generator<{ dic: PDFDict; fluxo: boolean }> {
  for (const [, raiz] of doc.context.enumerateIndirectObjects()) {
    const pilha: PDFObject[] = [raiz];
    while (pilha.length) {
      const o = pilha.pop()!;
      const dic = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
      if (dic) {
        yield { dic, fluxo: o instanceof PDFStream };
        for (const [, v] of dic.entries()) pilha.push(v);
      } else if (o instanceof PDFArray) for (const v of o.asArray()) pilha.push(v);
    }
  }
}

const nome = (dic: PDFDict, chave: string) => {
  const v = dic.context.lookup(dic.get(n(chave)));
  return v instanceof PDFName ? v.decodeText() : null;
};

function procurarAmeacas(doc: PDFDocument) {
  let assinado = false;
  for (const { dic, fluxo } of dicionarios(doc)) {
    const acao = nome(dic, "S");
    const sub = nome(dic, "Subtype");
    if (acao === "JavaScript" || (dic.has(n("JS")) && acao === "Rendition"))
      throw new ErroPublico(`Arquivo recusado: este PDF contém um programa (JavaScript) embutido. ${COMO_RESOLVER}`, 422);
    if (acao === "Launch")
      throw new ErroPublico("Arquivo recusado: este PDF tenta abrir outros programas no computador.", 422);
    if (dic.has(n("EF")) || nome(dic, "Type") === "EmbeddedFile")
      throw new ErroPublico(`Arquivo recusado: este PDF carrega outros arquivos escondidos dentro dele. ${COMO_RESOLVER}`, 422);
    if (["RichMedia", "3D", "Movie", "Screen", "Sound"].includes(sub ?? "") || (fluxo && sub === "PS"))
      throw new ErroPublico(`Arquivo recusado: este PDF contém mídia ou código executável. ${COMO_RESOLVER}`, 422);
    if (dic.has(n("ByteRange"))) assinado = true;
  }
  return { assinado };
}

function temCamadaOculta(doc: PDFDocument) {
  const oc = doc.context.lookup(doc.catalog.get(n("OCProperties")));
  if (!(oc instanceof PDFDict)) return false;
  const d = doc.context.lookup(oc.get(n("D")));
  if (!(d instanceof PDFDict)) return false;
  const off = doc.context.lookup(d.get(n("OFF")));
  return nome(d, "BaseState") === "OFF" || (off instanceof PDFArray && off.size() > 0);
}

const numeros = (doc: PDFDocument, o: PDFObject | undefined, qtd: number) => {
  const a = doc.context.lookup(o);
  if (!(a instanceof PDFArray) || a.size() !== qtd) return null;
  const v = a.asArray().map((x) => doc.context.lookup(x));
  return v.every((x) => x instanceof PDFNumber) ? v.map((x) => (x as PDFNumber).asNumber()) : null;
};

/**
 * Conta os itens de uma árvore (páginas ou campos) antes de o pdf-lib percorrê-la. Itens repetidos contam de novo: poucas
 * linhas de arquivo podem repetir o mesmo galho até virar bilhões de visitas.
 */
function conferirArvore(doc: PDFDocument, raiz: PDFObject | undefined, teto: number) {
  const pilha: (PDFObject | undefined)[] = [raiz];
  let total = 0;
  while (pilha.length) {
    const o = doc.context.lookup(pilha.pop());
    const filhos = o instanceof PDFDict ? doc.context.lookup(o.get(n("Kids"))) : o;
    if (!(filhos instanceof PDFArray)) continue;
    total += filhos.size();
    if (total > teto) throw suspeito();
    for (const f of filhos.asArray()) pilha.push(f);
  }
}

const TETO = { arvore: 20_000, anotacoes: 200_000, desenhadas: 20_000, campos: 20_000, camposMs: 15_000, letras: 1_000_000 };
type Gasto = { anotacoes: number; desenhadas: number };

/** Área visível como o pdf.js a calcula na prévia: cantos em qualquer ordem, recorte dentro da página, Carta se faltar. */
function acertarMedidas(doc: PDFDocument, pagina: PDFPage) {
  const caixa = (chave: string) => {
    const v = numeros(doc, pagina.node.getInheritableAttribute(n(chave)), 4);
    if (!v) return null;
    const c = [Math.min(v[0], v[2]), Math.min(v[1], v[3]), Math.max(v[0], v[2]), Math.max(v[1], v[3])];
    return c[2] > c[0] && c[3] > c[1] ? c : null;
  };
  const media = caixa("MediaBox") ?? [0, 0, 612, 792];
  const corte = caixa("CropBox") ?? media;
  const v = [Math.max(media[0], corte[0]), Math.max(media[1], corte[1]), Math.min(media[2], corte[2]), Math.min(media[3], corte[3])];
  const [x0, y0, x1, y1] = v[2] > v[0] && v[3] > v[1] ? v : media;
  pagina.node.set(n("MediaBox"), doc.context.obj(media));
  pagina.node.set(n("CropBox"), doc.context.obj([x0, y0, x1, y1]));
  const giro = pagina.getRotation().angle;
  if (giro % 90) pagina.setRotation(degrees(0));
}

/**
 * Quebra um texto longo antes de entregá-lo ao pdf-lib, que mede o texto inteiro a cada palavra: mil letras levavam
 * segundos e dez mil não terminavam. Com as linhas prontas e o tamanho da letra definido, o trabalho é proporcional ao texto.
 */
function quebrarCampo(campo: PDFTextField, texto: string, fonte: PDFFont) {
  const { width, height } = campo.acroField.getWidgets()[0].getRectangle();
  const largura = Math.max(width - 8, 20), espaco = fonte.widthOfTextAtSize(" ", 1);
  const paragrafos = texto.split(/\r\n|\r|\n/).map((p) => p.split(" ").map((t) => ({ t, l: fonte.widthOfTextAtSize(t, 1) })));
  let linhas: string[] = [], tamanho = 12;
  for (; tamanho >= 4; tamanho--) {
    linhas = [];
    for (const palavras of paragrafos) {
      let atual: string[] = [], ocupado = 0;
      for (const { t, l } of palavras) {
        if (atual.length && (ocupado + espaco + l) * tamanho > largura) { linhas.push(atual.join(" ")); atual = []; ocupado = 0; }
        ocupado += (atual.length ? espaco : 0) + l;
        atual.push(t);
      }
      linhas.push(atual.join(" "));
    }
    if (linhas.length * tamanho * 1.25 <= height - 6) break;
  }
  campo.setText(linhas.join("\n"));
  campo.setFontSize(Math.max(tamanho, 4));
}

/** Gera a aparência dos campos que vieram sem ela. Devolve false se algum não pôde ser mostrado. */
function atualizarCampos(form: PDFForm) {
  const fonte = form.getDefaultFont(), inicio = Date.now();
  let letras = 0, todos = true;
  for (const campo of form.getFields()) {
    if (Date.now() - inicio > TETO.camposMs) throw suspeito();
    try {
      if (!campo.needsAppearancesUpdate()) continue;
      if (campo instanceof PDFTextField) {
        const texto = campo.getText() ?? "";
        if ((letras += texto.length) > TETO.letras) throw suspeito();
        if (campo.isMultiline() && texto.length > 200) quebrarCampo(campo, texto, fonte);
      } else if ((campo instanceof PDFOptionList || campo instanceof PDFDropdown) && campo.getOptions().join("").length > 2000) {
        todos = false;
        continue;
      }
      campo.defaultUpdateAppearances(fonte);
    } catch (e) {
      if (e instanceof ErroPublico) throw e;
      todos = false; // por exemplo, letras que a fonte padrão não tem
    }
  }
  return todos;
}

/** Desenha na página o que os campos e anotações mostram (formulário preenchido, carimbo), para poder removê-los. */
function achatarAnotacoes(doc: PDFDocument, pagina: PDFPage, gasto: Gasto) {
  const lista = doc.context.lookup(pagina.node.get(n("Annots")));
  if (!(lista instanceof PDFArray) || !lista.size()) return;
  // Várias páginas podem apontar para a mesma lista gigante: o teto é do documento.
  if ((gasto.anotacoes += lista.size()) > TETO.anotacoes) throw suspeito();
  const { XObject } = pagina.node.normalizedEntries();
  for (const item of lista.asArray()) {
    const a = doc.context.lookup(item);
    if (!(a instanceof PDFDict) || ["Popup", "Link"].includes(nome(a, "Subtype") ?? "")) continue;
    const f = doc.context.lookup(a.get(n("F")));
    if (f instanceof PDFNumber && f.asNumber() & (2 | 32)) continue; // oculta
    const ap = doc.context.lookup(a.get(n("AP")));
    if (!(ap instanceof PDFDict)) continue;
    let ref = ap.get(n("N"));
    let aparencia = doc.context.lookup(ref);
    if (aparencia instanceof PDFDict) {
      const estado = nome(a, "AS");
      ref = estado ? aparencia.get(n(estado)) : undefined;
      aparencia = doc.context.lookup(ref);
    }
    if (!(aparencia instanceof PDFStream) || !(ref instanceof PDFRef)) continue;
    const r = numeros(doc, a.get(n("Rect")), 4);
    const b = numeros(doc, aparencia.dict.get(n("BBox")), 4);
    if (!r || !b) continue;
    const m = numeros(doc, aparencia.dict.get(n("Matrix")), 6) ?? [1, 0, 0, 1, 0, 0];
    const xs: number[] = [], ys: number[] = [];
    for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) {
      xs.push(m[0] * x + m[2] * y + m[4]);
      ys.push(m[1] * x + m[3] * y + m[5]);
    }
    const [bx, by] = [Math.min(...xs), Math.min(...ys)];
    const [bw, bh] = [Math.max(...xs) - bx, Math.max(...ys) - by];
    if (!bw || !bh) continue;
    const sx = Math.abs(r[2] - r[0]) / bw, sy = Math.abs(r[3] - r[1]) / bh;
    aparencia.dict.set(n("Type"), n("XObject"));
    aparencia.dict.set(n("Subtype"), n("Form"));
    if (++gasto.desenhadas > TETO.desenhadas) throw suspeito();
    // Sem newXObject: ele relê todos os nomes da página a cada anotação.
    let chave = n(`Anot${gasto.desenhadas}`);
    while (XObject.has(chave)) chave = n(`${chave.decodeText()}x`);
    XObject.set(chave, ref);
    pagina.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(sx, 0, 0, sy, Math.min(r[0], r[2]) - bx * sx, Math.min(r[1], r[3]) - by * sy),
      drawObject(chave),
      popGraphicsState(),
    );
  }
}

const CHAVES_DA_PAGINA = new Set(["Type", "Parent", "MediaBox", "CropBox", "Rotate", "Resources", "Contents", "UserUnit", "Group"]);
const CHAVES_EXTERNAS = ["F", "FFilter", "FDecodeParms", "Metadata", "PieceInfo", "Ref", "OPI", "AF"];

const comSenha = () => new ErroPublico(`Este PDF está protegido por senha. ${COMO_RESOLVER}`, 422);

async function reconstruirPdf(bytes: Buffer): Promise<Resultado> {
  try {
    medirEstrutura(bytes);
  } catch (e) {
    // Com senha, os blocos vêm cifrados e parecem danificados. Só a mensagem muda: o arquivo é recusado do mesmo jeito.
    throw /\/Encrypt\s*(\d+\s+\d+\s+R|<<)/.test(bytes.toString("latin1")) ? comSenha() : e;
  }
  return comTetos(() => reconstruir(bytes));
}

async function reconstruir(bytes: Buffer): Promise<Resultado> {
  try {
    const origem = await PDFDocument.load(bytes, { updateMetadata: false });
    conferirArvore(origem, origem.catalog.get(n("Pages")), TETO.arvore);
    const total = origem.getPageCount();
    if (!total) throw new Error("sem páginas");
    if (total > LIMITES.paginas) throw new ErroPublico(`O documento tem ${total} páginas. O limite é de ${LIMITES.paginas}.`, 422);
    const { assinado } = procurarAmeacas(origem);
    if (temCamadaOculta(origem)) throw new ErroPublico(`Este PDF tem camadas ocultas, que poderiam mudar o conteúdo depois da assinatura. ${COMO_RESOLVER}`, 422);

    const avisos: string[] = [];
    if (assinado) avisos.push("Este documento já tem uma assinatura com certificado digital. Ela continua visível na página, mas deixa de ser verificável no arquivo novo.");
    const formulario = origem.context.lookup(origem.catalog.get(n("AcroForm")));
    if (formulario instanceof PDFDict) {
      conferirArvore(origem, formulario.get(n("Fields")), TETO.campos);
      let mostrados = false;
      try {
        mostrados = atualizarCampos(origem.getForm());
      } catch (e) {
        if (e instanceof ErroPublico) throw e;
      }
      if (!mostrados) {
        avisos.push("Alguns campos de formulário podem não aparecer. Confira a prévia antes de pagar.");
      }
    }
    const gasto: Gasto = { anotacoes: 0, desenhadas: 0 };
    for (const p of origem.getPages()) {
      acertarMedidas(origem, p);
      achatarAnotacoes(origem, p, gasto);
      for (const [k] of p.node.entries()) if (!CHAVES_DA_PAGINA.has(k.decodeText())) p.node.delete(k);
    }

    const novo = await PDFDocument.create();
    for (const p of await novo.copyPages(origem, origem.getPageIndices())) novo.addPage(p);
    for (const { dic, fluxo } of dicionarios(novo)) if (fluxo) for (const k of CHAVES_EXTERNAS) dic.delete(n(k));
    procurarAmeacas(novo);
    const pdf = await novo.save();
    if (pdf.length > LIMITES.arquivoBytes * 2) throw new ErroPublico("O documento ficou grande demais para ser processado.", 422);
    return { pdf, paginas: total, avisos };
  } catch (e) {
    if (e instanceof ErroPublico) throw e;
    // Pelo texto: os erros do pdf-lib chegam como Error comum, e instanceof EncryptedPDFError é sempre falso.
    if (e instanceof Error && /is encrypted/.test(e.message)) throw comSenha();
    throw new ErroPublico(`Não foi possível ler este PDF. Ele pode estar danificado. ${COMO_RESOLVER}`, 422);
  }
}

/**
 * Aplica as assinaturas (`imagens`: id -> PNG). x, y e largura são frações (0 a 1) da página como ela aparece na tela,
 * a partir do canto superior esquerdo. Com `registro`, acrescenta no fim a página com quem assinou.
 */
export async function aplicarAssinatura(
  base: Uint8Array, imagens: Map<string, Uint8Array>, posicoes: Posicao[], registro?: { nome: string; assinantes: Assinante[] },
) {
  const doc = await PDFDocument.load(base, { updateMetadata: false });
  const usadas = new Map<string, Omit<NoRegistro, "pessoa">>();
  for (const { assinatura } of posicoes) {
    if (usadas.has(assinatura)) continue;
    const png = imagens.get(assinatura);
    if (!png) throw new ErroPublico("Uma das assinaturas colocadas no documento não existe mais. Atualize a página e confira.", 409);
    usadas.set(assinatura, { imagem: await doc.embedPng(png), paginas: new Set() });
  }
  const paginas = doc.getPages();
  for (const p of posicoes) {
    const pagina = paginas[p.pagina];
    if (!pagina) throw new ErroPublico("Posição fora do documento.");
    const { imagem, paginas: ondeAparece } = usadas.get(p.assinatura)!;
    ondeAparece.add(p.pagina);
    const giro = ((pagina.getRotation().angle % 360) + 360) % 360;
    const media = pagina.getMediaBox(), corte = pagina.getCropBox();
    const x0 = Math.max(media.x, corte.x), y0 = Math.max(media.y, corte.y);
    const w = Math.min(media.x + media.width, corte.x + corte.width) - x0;
    const h = Math.min(media.y + media.height, corte.y + corte.height) - y0;
    const [telaL, telaA] = giro % 180 ? [h, w] : [w, h];
    const larg = p.largura * telaL;
    const alt = (larg * imagem.height) / imagem.width;
    const u = p.x, v = p.y + alt / telaA; // canto inferior esquerdo, na tela
    const [x, y] =
      giro === 90 ? [x0 + v * w, y0 + u * h]
      : giro === 180 ? [x0 + (1 - u) * w, y0 + v * h]
      : giro === 270 ? [x0 + (1 - v) * w, y0 + (1 - u) * h]
      : [x0 + u * w, y0 + (1 - v) * h];
    pagina.drawImage(imagem, { x, y, width: larg, height: alt, rotate: degrees(giro) });
  }
  if (registro) {
    const itens = registro.assinantes.flatMap((pessoa) => (usadas.has(pessoa.id) ? [{ pessoa, ...usadas.get(pessoa.id)! }] : []));
    await acrescentarRegistro(doc, base, registro.nome, itens);
  }
  return doc.save();
}
