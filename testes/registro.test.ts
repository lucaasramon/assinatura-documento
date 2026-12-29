import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { before, test } from "node:test";
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { aplicarAssinatura } from "../src/lib/servidor/inspecao";
import { dataHora, resumirPaginas } from "../src/lib/servidor/registro";
import type { Assinante, Posicao } from "../src/lib/tipos";

const EM = Date.UTC(2026, 11, 28, 2, 30, 5); // 27/12 às 23:30:05 em Brasília
let base: Uint8Array, png: Buffer;
before(async () => {
  const d = await PDFDocument.create();
  for (let i = 0; i < 5; i++) d.addPage([400, 400]);
  base = await d.save();
  png = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="150"><path d="M20 90C80 0 90 150 160 70S260 20 380 100" fill="none" stroke="#124" stroke-width="7"/></svg>')).png().toBuffer();
});
const pessoa = (id: string, nome: string, origem: Assinante["origem"] = "aqui"): Assinante => ({ id, nome, em: EM, origem });
const em = (assinatura: string, ...paginas: number[]): Posicao[] => paginas.map((pagina) => ({ assinatura, pagina, x: 0.1, y: 0.1, largura: 0.3 }));

/** Lê do conteúdo das páginas cada linha escrita pelo pdf-lib, com posição e tamanho. */
async function linhas(pdf: Uint8Array) {
  const d = await PDFDocument.load(pdf);
  return d.getPages().map((p) => {
    const lista = p.node.Contents();
    const fluxos = lista instanceof PDFArray ? lista.asArray().map((r) => d.context.lookup(r)) : [lista];
    const cru = fluxos.map((f) => (f instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(f).decode()).toString("latin1") : "")).join("\n");
    return [...cru.matchAll(/\/(\S+) ([\d.]+) Tf[\s\S]*?1 0 0 1 ([\d.]+) ([\d.]+) Tm\s*<([0-9A-F]*)> Tj/g)].map(([, fonte, tamanho, x, y, hex]) => ({
      negrito: fonte.startsWith("Helvetica-Bold"), tamanho: Number(tamanho), x: Number(x), y: Number(y),
      texto: new TextDecoder("windows-1252").decode(Buffer.from(hex, "hex")),
    }));
  });
}
const textos = async (pdf: Uint8Array) => (await linhas(pdf)).map((p) => p.map((l) => l.texto).join(" "));

test("registro mostra só quem aparece no documento, com horário de Brasília e o código do PDF sem assinatura", async () => {
  const pdf = await aplicarAssinatura(base, new Map([["a", png], ["b", png]]), [...em("a", 0, 1, 2, 4, 4), ...em("b", 3)],
    { nome: "Contrato de locação", assinantes: [pessoa("a", "Ana Conceição"), pessoa("b", "Beto", "link"), pessoa("c", "Quem Não Usou")] });
  const t = await textos(pdf);
  assert.equal(t.length, 6);
  for (const trecho of ["Registro de assinaturas", "Contrato de locação", "Ana Conceição", "27/12/2026 às 23:30:05 (horário de Brasília)", "No navegador de quem enviou",
    "Aparece nas páginas 1 a 3, 5", "Por link, em outro aparelho", "Aparece na página 4", createHash("sha256").update(base).digest("hex"),
    "não tiveram a identidade verificada", "Lei 14.063/2020", "sem certificado ICP-Brasil", "página 1 de 1"]) assert.ok(t[5].includes(trecho), trecho);
  assert.doesNotMatch(t[5], /Quem Não Usou|\?/);
});

test("nome fora do alfabeto latino não derruba o registro", async () => {
  const pdf = await aplicarAssinatura(base, new Map([["a", png], ["b", png]]), [...em("a", 0), ...em("b", 0)],
    { nome: "契約 📄\n2026", assinantes: [pessoa("a", "Łukasz Nguyễn"), pessoa("b", "王小明 😀")] });
  const t = (await textos(pdf))[5];
  assert.match(t, /Lukasz Nguy[eê]n/);
  assert.match(t, /\?\?\? \?/);
  assert.match(t, /não consegue mostrar/);
});

test("dez nomes compridos quebram linha e ocupam mais de uma página sem cortar nada", async () => {
  const ids = Array.from({ length: 10 }, (_, i) => `id${i}`);
  const nomes = ids.map((_, i) => `${i}${(i % 2 ? "W" : "Wagner Silva ").repeat(80)}`.slice(0, 80).trim());
  const pdf = await aplicarAssinatura(base, new Map(ids.map((id) => [id, png])), ids.flatMap((id) => em(id, 0, 2, 4)),
    { nome: "N".repeat(120), assinantes: ids.map((id, i) => pessoa(id, nomes[i])) });
  const t = (await textos(pdf)).slice(5);
  assert.ok(t.length >= 2);
  const junto = t.join("").replace(/ /g, "");
  for (const nome of nomes) assert.ok(junto.includes(nome.replace(/ /g, "")), nome);
  t.forEach((x, i) => assert.ok(x.includes(`página ${i + 1} de ${t.length}`)));
  // Nada passa das margens.
  const d = await PDFDocument.create();
  const [normal, negrito] = [await d.embedFont(StandardFonts.Helvetica), await d.embedFont(StandardFonts.HelveticaBold)];
  for (const l of (await linhas(pdf)).flat())
    assert.ok(l.x >= 50 && l.x + (l.negrito ? negrito : normal).widthOfTextAtSize(l.texto, l.tamanho) <= 545.3 && l.y >= 36, l.texto);
});

test("sem registro não acrescenta página, cada imagem entra uma vez e id desconhecido é recusado", async () => {
  const pdf = await aplicarAssinatura(base, new Map([["a", png], ["b", png]]), em("a", 0, 0, 1, 2));
  const d = await PDFDocument.load(pdf);
  assert.equal(d.getPageCount(), 5);
  const imagens = d.context.enumerateIndirectObjects().filter(([, o]) => /\/Subtype \/Image/.test(o.toString()) && /\/SMask/.test(o.toString()));
  assert.equal(imagens.length, 1);
  await assert.rejects(aplicarAssinatura(base, new Map([["a", png]]), em("z", 0)), /não existe mais/);
});

test("resume páginas e formata o horário", () => {
  assert.equal(resumirPaginas([4, 0, 1]), "1, 2, 5");
  assert.equal(resumirPaginas([2, 3, 4, 9]), "3 a 5, 10");
  assert.equal(dataHora(EM), "27/12/2026 às 23:30:05 (horário de Brasília)");
});
