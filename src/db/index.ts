import "server-only";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const url = process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:dados/assinar-documentos.db";
const criar = () =>
  drizzle(createClient({ url, timeout: 8000, authToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN }), { schema });

const g = globalThis as unknown as { __db?: ReturnType<typeof criar> };
export const db = g.__db ?? criar();
if (process.env.NODE_ENV !== "production") g.__db = db;

export * from "./schema";
