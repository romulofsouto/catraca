import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getEnv } from "@/src/config/env";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { createDatabase, createPool } from "@/src/infra/persistence/database";
import { seedDatabase } from "@/src/infra/persistence/seed";

const WAIT_LIMIT_MS = 60_000;
const RETRY_INTERVAL_MS = 1_000;

function describe(error: unknown): string {
  // O Drizzle envolve o erro do banco e inclui os parâmetros na mensagem; mostre só a causa.
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  if (cause instanceof AggregateError) return cause.errors.map(describe).join("; ");
  return cause instanceof Error ? cause.message : String(cause);
}

/** Senha errada ou banco inexistente não se resolvem com espera. */
function isPermanent(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^(28|3D)/.test(code);
}

async function main() {
  const env = getEnv();
  const pool = createPool(env.databaseUrl);
  const db = createDatabase(pool);

  let step = "conectar ao banco de dados";
  try {
    const deadline = Date.now() + WAIT_LIMIT_MS;
    for (;;) {
      try {
        await pool.query("select 1");
        break;
      } catch (error) {
        if (isPermanent(error) || Date.now() > deadline) throw error;
        console.log(`Aguardando o banco de dados: ${describe(error)}`);
        await new Promise((resolve) => setTimeout(resolve, RETRY_INTERVAL_MS));
      }
    }

    step = "aplicar as migrações";
    await migrate(db, { migrationsFolder: "drizzle" });
    console.log("Migrações aplicadas.");

    step = "carregar a seed";
    await seedDatabase(db, new ScryptPasswordHasherGateway(), env.partnerApiKey);
    console.log("Seed carregada.");
  } catch (error) {
    throw new Error(`Falha ao ${step}: ${describe(error)}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
