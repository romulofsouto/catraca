import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

export type Database = NodePgDatabase;

export function createPool(connectionString: string): Pool {
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5_000,
  });
  // Sem este ouvinte, a queda de uma conexão ociosa encerra o processo.
  pool.on("error", (error) => {
    console.error(`Conexão ociosa com o banco encerrada: ${error.message}`);
  });
  return pool;
}

export function createDatabase(pool: Pool): Database {
  return drizzle(pool);
}

export async function isDatabaseReady(db: Database): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}
