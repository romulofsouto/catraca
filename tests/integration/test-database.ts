import { randomBytes } from "node:crypto";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { createDatabase, createPool } from "@/src/infra/persistence/database";

async function runAsAdmin(statement: string): Promise<void> {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/** Banco novo e migrado para cada arquivo de teste, para que rodem ao mesmo tempo. */
export async function createTestDatabase() {
  const adminUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl) throw new Error("TEST_DATABASE_URL ausente. Rode os testes com: npm test");

  const name = `catraca_integration_${randomBytes(6).toString("hex")}`;
  await runAsAdmin(`create database ${name}`);
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = createPool(url.href);
  const db = createDatabase(pool);
  await migrate(db, { migrationsFolder: "drizzle" });

  return {
    db,
    async drop() {
      await pool.end();
      await runAsAdmin(`drop database ${name}`);
    },
  };
}
