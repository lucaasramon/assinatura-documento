#!/usr/bin/env node
/** Aplica as migrações pendentes da pasta drizzle/ no banco configurado. */
import fs from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:dados/assinar-documentos.db";
// Na Vercel o disco não persiste: sem banco remoto, o build para aqui em vez de publicar um site quebrado.
if (process.env.VERCEL && url.startsWith("file:")) {
  console.error("✖ Banco não configurado na Vercel: conecte o Turso (Storage) ou defina DATABASE_URL e DATABASE_AUTH_TOKEN.");
  process.exit(1);
}
if (url.startsWith("file:")) fs.mkdirSync("dados", { recursive: true });
const cliente = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN });
if (url.startsWith("file:")) await cliente.execute("PRAGMA journal_mode = WAL"); // leituras e gravações ao mesmo tempo
const db = drizzle(cliente);
await migrate(db, { migrationsFolder: "drizzle" });
console.log(`✔ Banco atualizado (${url.startsWith("file:") ? url : "remoto"}).`);
