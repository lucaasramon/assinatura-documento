import { sql } from "drizzle-orm";
import { blob, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

const criadoEm = integer("criado_em", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`);

export type StatusDocumento = "enviando" | "processando" | "pronto" | "apagado";
export type StatusPedido = "pendente" | "pago" | "cancelado" | "reembolsado";
export interface Pix { copiaECola: string; qrBase64?: string; expiraEm: number }

/** Não guarda nome de arquivo nem conteúdo legível: isso fica cifrado em `blocos`. */
export const documentos = sqliteTable("documentos", {
  id: text("id").primaryKey(),
  acessoHash: text("acesso_hash").notNull(),
  status: text("status").$type<StatusDocumento>().notNull().default("enviando"),
  tipo: text("tipo").$type<"pdf" | "imagem">().notNull(),
  tamanho: integer("tamanho").notNull(),
  paginas: integer("paginas"),
  avisos: text("avisos", { mode: "json" }).$type<string[]>(),
  /** true se há ao menos uma assinatura; quem assinou fica cifrado em `blocos`. */
  temAssinatura: integer("tem_assinatura", { mode: "boolean" }).notNull().default(false),
  /** Nome do conjunto de blocos do PDF assinado mais recente. */
  assinadoRef: text("assinado_ref"),
  criadoEm,
  expiraEm: integer("expira_em", { mode: "timestamp_ms" }).notNull(),
}, (t) => [index("documentos_expira").on(t.status, t.expiraEm)]);

export const blocos = sqliteTable("blocos", {
  documentoId: text("documento_id").notNull(),
  conjunto: text("conjunto").notNull(),
  indice: integer("indice").notNull(),
  dados: blob("dados", { mode: "buffer" }).notNull(),
}, (t) => [primaryKey({ columns: [t.documentoId, t.conjunto, t.indice] })]);

export const pedidos = sqliteTable("pedidos", {
  codigo: text("codigo").primaryKey(),
  documentoId: text("documento_id").notNull(),
  email: text("email").notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  status: text("status").$type<StatusPedido>().notNull().default("pendente"),
  provedor: text("provedor").notNull(),
  referenciaExterna: text("referencia_externa"),
  pix: text("pix", { mode: "json" }).$type<Pix>(),
  consultadoEm: integer("consultado_em").notNull().default(0),
  criadoEm,
  pagoEm: integer("pago_em", { mode: "timestamp_ms" }),
}, (t) => [index("pedidos_documento").on(t.documentoId), index("pedidos_referencia").on(t.referenciaExterna)]);

export const limites = sqliteTable("limites", {
  chave: text("chave").primaryKey(),
  contagem: integer("contagem").notNull(),
  ate: integer("ate").notNull(),
});
