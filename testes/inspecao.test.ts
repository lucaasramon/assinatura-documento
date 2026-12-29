import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import { degrees, PDFArray, PDFDocument, PDFName, PDFString, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { aplicarAssinatura, inspecionar, limparAssinatura, medirEstrutura } from "../src/lib/servidor/inspecao";

async function pdf(mexer?: (d: PDFDocument) => void | Promise<void>, paginas = 1) {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < paginas; i++) d.addPage([595, 842]).drawText(`Contrato ${i + 1}`, { x: 50, y: 780, font: f });
  await mexer?.(d);
  return Buffer.from(await d.save());
}
const recusa = (b: Buffer, re: RegExp, tipo: "pdf" | "imagem" = "pdf") =>
  assert.rejects(inspecionar(b, tipo), (e: Error) => { assert.match(e.message, re); return true; });
const acaoAoAbrir = (acao: Record<string, unknown>) => (d: PDFDocument) => { d.catalog.set(PDFName.of("OpenAction"), d.context.obj(acao as never)); };

test("aceita PDF comum e devolve outro arquivo", async () => {
  const r = await inspecionar(await pdf(undefined, 3), "pdf");
  assert.equal(r.paginas, 3);
  assert.deepEqual(r.avisos, []);
});

test("recusa executável, HTML e script com nome de PDF ou de imagem", async () => {
  const exe = Buffer.concat([Buffer.from("MZ\x90\0"), Buffer.alloc(500)]);
  await recusa(exe, /não é um PDF/);
  await recusa(Buffer.from("<html><script>alert(1)</script></html>"), /não é um PDF/);
  await recusa(exe, /não é uma imagem/, "imagem");
  await recusa(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), /não é uma imagem/, "imagem");
  await recusa(await pdf(), /não é uma imagem/, "imagem");
});

test("recusa JavaScript, Launch, anexos e mídia", async () => {
  await recusa(await pdf(acaoAoAbrir({ S: "JavaScript", JS: PDFString.of("app.alert(1)") })), /JavaScript/);
  await recusa(await pdf((d) => d.addJavaScript("x", "app.alert(1)")), /JavaScript/);
  await recusa(await pdf(acaoAoAbrir({ S: "Launch", F: PDFString.of("cmd.exe") })), /abrir outros programas/);
  await recusa(await pdf((d) => d.attach(Buffer.from("MZ"), "virus.exe")), /outros arquivos/);
  await recusa(await pdf((d) => { d.context.register(d.context.obj({ Subtype: "RichMedia" })); }), /mídia/);
});

test("recusa JavaScript com o nome disfarçado (#xx)", async () => {
  const d = await PDFDocument.create();
  d.addPage();
  d.catalog.set(PDFName.of("OpenAction"), d.context.obj({ S: "JavaScript", JS: PDFString.of("x") }));
  const cru = Buffer.from(await d.save({ useObjectStreams: false })).toString("latin1").replace("/JavaScript", "/J#61vaScript");
  await recusa(Buffer.from(cru, "latin1"), /JavaScript/);
});

test("links e ações somem do arquivo reconstruído", async () => {
  const b = await pdf((d) => {
    const p = d.getPage(0);
    p.node.set(PDFName.of("AA"), d.context.obj({ O: { S: "URI", URI: PDFString.of("http://mal.example") } }));
    p.node.set(PDFName.of("Annots"), d.context.obj([d.context.register(d.context.obj({
      Type: "Annot", Subtype: "Link", Rect: [0, 0, 99, 99], A: { S: "URI", URI: PDFString.of("http://mal.example") } }))]));
  });
  const { pdf: limpo } = await inspecionar(b, "pdf");
  const d = await PDFDocument.load(limpo);
  const tudo = d.context.enumerateIndirectObjects().map(([, o]) => o.toString()).join("\n");
  assert.doesNotMatch(tudo, /mal\.example|\/AA|\/Annots/);
});

test("campo de formulário preenchido continua visível", async () => {
  const b = await pdf((d) => { const c = d.getForm().createTextField("nome"); c.setText("Maria"); c.addToPage(d.getPage(0), { x: 50, y: 600 }); });
  const d = await PDFDocument.load((await inspecionar(b, "pdf")).pdf);
  assert.equal(d.catalog.has(PDFName.of("AcroForm")), false);
  assert.match(d.context.enumerateIndirectObjects().map(([, o]) => o.toString()).join("\n"), /\/Subtype \/Form/);
});

test("recusa camadas ocultas e excesso de páginas", async () => {
  await recusa(await pdf((d) => {
    const g = d.context.register(d.context.obj({ Type: "OCG", Name: PDFString.of("x") }));
    d.catalog.set(PDFName.of("OCProperties"), d.context.obj({ OCGs: [g], D: { OFF: [g] } }));
  }), /camadas ocultas/);
  await recusa(await pdf(undefined, 61), /61 páginas/);
});

test("recusa bomba de descompressão sem travar", async () => {
  const bomba = deflateSync(Buffer.alloc(200 * 1024 * 1024), { level: 9 });
  const monta = (nome: string) => Buffer.concat([
    Buffer.from(`%PDF-1.5\n1 0 obj\n<< /Type /${nome} /N 1 /First 4 /Filter /FlateDecode /Length ${bomba.length} >>\nstream\n`), bomba,
    Buffer.from("\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF")]);
  const t = Date.now();
  await recusa(monta("ObjStm"), /suspeita/);
  await recusa(monta("Obj#53tm"), /suspeita/);
  assert.ok(Date.now() - t < 5000);
});

test("estrutura normal passa na medição e lixo é recusado com mensagem clara", async () => {
  medirEstrutura(await pdf());
  await recusa(Buffer.from("%PDF-1.7\nlixo"), /Não foi possível ler/);
});

test("imagem é regravada: metadados e dados escondidos somem", async () => {
  const jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#c33" } })
    .withExif({ IFD0: { Copyright: "SEGREDO_GPS" } }).jpeg().toBuffer();
  const { pdf: p } = await inspecionar(Buffer.concat([jpg, Buffer.from("<?php system($_GET[1]); ?>")]), "imagem");
  const cru = Buffer.from(p).toString("latin1");
  assert.doesNotMatch(cru, /SEGREDO_GPS|php system/);
});

test("assinatura vazia ou falsa é recusada", async () => {
  const vazia = await sharp({ create: { width: 300, height: 100, channels: 4, background: "#0000" } }).png().toBuffer();
  await assert.rejects(limparAssinatura(vazia), /vazia/);
  await assert.rejects(limparAssinatura(Buffer.from("GIF89a")), /Não foi possível/);
});

test("posição da assinatura respeita páginas giradas e recortadas", async () => {
  const png = await sharp({ create: { width: 200, height: 100, channels: 4, background: "#000" } }).png().toBuffer();
  for (const giro of [0, 90, 180, 270] as const) {
    const d = await PDFDocument.create();
    const p = d.addPage([600, 900]);
    p.setCropBox(10, 20, 500, 800);
    p.setRotation(degrees(giro));
    const s = await aplicarAssinatura(await d.save(), new Map([["a", png]]), [{ assinatura: "a", pagina: 0, x: 0.2, y: 0.1, largura: 0.1 }]);
    const d2 = await PDFDocument.load(s);
    const cont = d2.getPage(0).node.Contents() as PDFArray;
    const txt = await textoDe(cont, d2);
    const m = [...txt.matchAll(/1 0 0 1 (-?[\d.]+) (-?[\d.]+) cm/g)].map((v) => [Number(v[1]), Number(v[2])]);
    const [tl, ta] = giro % 180 ? [800, 500] : [500, 800];
    const u = 0.2, v = 0.1 + (0.1 * tl) / 2 / ta;
    const esperado = { 0: [10 + u * 500, 20 + (1 - v) * 800], 90: [10 + v * 500, 20 + u * 800], 180: [10 + (1 - u) * 500, 20 + v * 800], 270: [10 + (1 - v) * 500, 20 + (1 - u) * 800] }[giro];
    assert.ok(m.some(([a, b]) => Math.abs(a - esperado[0]) < 0.01 && Math.abs(b - esperado[1]) < 0.01), `giro ${giro}: ${JSON.stringify(m)}`);
  }
});

async function textoDe(c: PDFArray, d: PDFDocument) {
  const { decodePDFRawStream, PDFRawStream } = await import("pdf-lib");
  return c.asArray().map((r) => { const s = d.context.lookup(r); return s instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(s).decode()).toString("latin1") : ""; }).join("\n");
}
