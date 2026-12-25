import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalDb = globalThis as typeof globalThis & { __pool?: Pool };

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada");
  const pool = globalDb.__pool ?? new Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 5_000 });
  globalDb.__pool = pool;
  return drizzle(pool, { schema });
}
