import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { decodePDFRawStream, PDFContext, PDFObjectStreamParser, PDFParser, PDFRawStream, PDFXRefStreamParser } from "pdf-lib";
import { ErroPublico } from "./erro";

/**
 * Tetos de trabalho do pdf-lib por documento. Um PDF de poucos KB pode mandar o leitor descompactar gigabytes, reler o
 * mesmo trecho milhares de vezes ou criar bilhões de entradas. Aqui o limite fica dentro do próprio leitor, então não
 * depende de reconhecer como o arquivo foi escrito.
 *
 * O consumo é somado por `comTetos`, em um AsyncLocalStorage: pedidos simultâneos não dividem a conta, e fora dele o
 * pdf-lib se comporta como sempre. As classes são alcançadas pelos objetos que o pdf-lib exporta, para valer na cópia
 * que o Next empacotou.
 */
export const TETOS = { descompactado: 32 * 1024 * 1024, lido: 48 * 1024 * 1024, objetos: 3_000_000, posicoes: 1_000_000_000 };
type Consumo = Record<keyof typeof TETOS, number> & { estourou: boolean };

const conta = new AsyncLocalStorage<Consumo>();

function somar(c: Consumo, campo: keyof typeof TETOS, valor: number) {
  c[campo] += valor;
  if (c[campo] <= TETOS[campo]) return;
  c.estourou = true;
  throw new Error("PDF acima do teto de trabalho");
}

type Proto = Record<PropertyKey, unknown>;
/** Troca um método no protótipo que o define, uma vez só (em desenvolvimento este módulo pode ser recarregado). */
function trocar(objeto: object, metodo: string, criar: (original: (...a: never[]) => unknown) => (...a: never[]) => unknown) {
  let p: object | null = objeto;
  while (p && !Object.hasOwn(p, metodo)) p = Object.getPrototypeOf(p);
  if (!p) throw new Error(`O pdf-lib mudou: não encontrei ${metodo}. Reveja pdf-seguro.ts.`);
  const proto = p as Proto, original = Symbol.for(`pdf-seguro:${metodo}`);
  proto[original] ??= proto[metodo];
  proto[metodo] = criar(proto[original] as (...a: never[]) => unknown);
}

// Todos os descompactadores herdam ensureBuffer, chamado antes de aumentar a saída.
const vazio = PDFRawStream.of(PDFContext.create().obj({ Filter: "FlateDecode" }), new Uint8Array([0x78, 0x9c, 0x03, 0, 0, 0, 0, 1]));
trocar(decodePDFRawStream(vazio), "ensureBuffer", (original) => function (this: { buffer: Uint8Array }, pedido: never) {
  const c = conta.getStore();
  const antes = this.buffer.byteLength;
  // Só cobra quando vai crescer. O buffer dobra de tamanho: a cobrança é pela memória que ele passa a ocupar.
  if (c && (pedido as number) > antes) somar(c, "descompactado", Math.max(pedido as number, antes * 2) - antes);
  return original.call(this, pedido);
});

// Todo objeto lido, do arquivo ou de um bloco compactado, passa por parseObject, que é recursivo e síncrono.
let profundidade = 0;
trocar(PDFObjectStreamParser.prototype, "parseObject", (original) => function (this: { bytes: { offset(): number } }) {
  const c = conta.getStore();
  if (!c) return original.call(this);
  somar(c, "objetos", 1);
  if (profundidade) return original.call(this);
  const inicio = this.bytes.offset();
  profundidade++;
  try {
    return original.call(this);
  } finally {
    profundidade--;
    // Conta também o que foi percorrido em vão, como a busca pelo fim de um bloco que não existe.
    somar(c, "lido", Math.max(0, this.bytes.offset() - inicio));
  }
});

// Objeto ilegível: o pdf-lib tenta seguir em frente. Depois do estouro, para de vez. Antes dele, calcula a linha e a coluna
// do erro relendo o arquivo desde o começo, o que pesa quando há milhares de objetos assim.
trocar(PDFParser.prototype, "tryToParseInvalidIndirectObject", (original) => function (this: { bytes: { offset(): number } }) {
  const c = conta.getStore();
  if (c?.estourou) throw new Error("PDF acima do teto de trabalho");
  if (c) somar(c, "posicoes", this.bytes.offset());
  return original.call(this as never);
});

// O pdf-lib não usa as entradas do XRef, e a quantidade delas é a que o arquivo declarar.
trocar(PDFXRefStreamParser.prototype, "parseEntries", (original) => function (this: unknown) {
  return conta.getStore() ? [] : original.call(this as never);
});

export const suspeito = () => new ErroPublico("Este PDF foi montado de forma suspeita e não pode ser aberto com segurança.", 422);

/** Roda `fn` com os tetos. O pdf-lib engole erros de leitura, por isso o estouro é conferido no fim. */
export async function comTetos<T>(fn: () => Promise<T>): Promise<T> {
  const c: Consumo = { descompactado: 0, lido: 0, objetos: 0, posicoes: 0, estourou: false };
  try {
    const r = await conta.run(c, fn);
    if (c.estourou) throw suspeito();
    return r;
  } catch (e) {
    throw c.estourou ? suspeito() : e;
  }
}
