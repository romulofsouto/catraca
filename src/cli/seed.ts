import { getEnv } from "@/src/config/env";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { createDatabase, createPool } from "@/src/infra/persistence/database";
import { seedDatabase } from "@/src/infra/persistence/seed";

async function main() {
  const env = getEnv();
  const pool = createPool(env.databaseUrl);
  try {
    await seedDatabase(createDatabase(pool), new ScryptPasswordHasherGateway(), env.partnerApiKey);
    console.log("Seed carregada.");
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  console.error(`Falha ao carregar a seed: ${cause instanceof Error ? cause.message : cause}`);
  process.exitCode = 1;
});
