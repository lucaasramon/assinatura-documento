import type * as Pdfjs from "pdfjs-dist";

let modulo: Promise<typeof Pdfjs> | undefined;
/** Carrega o pdf.js servido pelo próprio site (public/pdfjs), sem passar pelo empacotador. */
function carregar() {
  const url = "/pdfjs/pdf.min.mjs";
  modulo ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url).then((m: typeof Pdfjs) => {
    m.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    return m;
  });
  modulo.catch(() => { modulo = undefined; });
  return modulo;
}

export async function abrirPdf(url: string, convite?: string) {
  const [lib, r] = await Promise.all([carregar(), fetch(url, { cache: "no-store", headers: convite ? { "X-Convite": convite } : {} })]);
  if (!r.ok) throw new Error("Não foi possível carregar o documento.");
  return lib.getDocument({
    data: new Uint8Array(await r.arrayBuffer()),
    cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/", iccUrl: "/pdfjs/iccs/",
    enableXfa: false,
  }).promise;
}
export type Pdf = Pdfjs.PDFDocumentProxy;
export type PaginaPdf = Pdfjs.PDFPageProxy;
