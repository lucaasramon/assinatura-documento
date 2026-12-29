/** Copia o leitor de PDF (pdf.js) para public/, para nada ser carregado de outro site. */
import fs from "node:fs";
const de = "node_modules/pdfjs-dist";
const para = "public/pdfjs";
fs.rmSync(para, { recursive: true, force: true });
fs.mkdirSync(para, { recursive: true });
for (const f of fs.readdirSync(`${de}/legacy/build`))
  if (/^pdf(\.renderer|\.worker)?\.min\.mjs$/.test(f)) fs.copyFileSync(`${de}/legacy/build/${f}`, `${para}/${f}`);
for (const d of ["cmaps", "standard_fonts", "wasm", "iccs"]) fs.cpSync(`${de}/${d}`, `${para}/${d}`, { recursive: true });
