import type { Pool } from "pg";
import { getEnv } from "@/src/config/env";
import { createDatabase, createPool, isDatabaseReady } from "@/src/infra/persistence/database";

/**
 * O Next.js pode carregar este módulo mais de uma vez no mesmo processo. O pool
 * fica em `globalThis` para que as cópias dividam as mesmas conexões.
 */
const shared = globalThis as typeof globalThis & { catracaPool?: Pool };

function build() {
  const pool = (shared.catracaPool ??= createPool(getEnv().databaseUrl));
  const db = createDatabase(pool);

  return {
    isDatabaseReady: () => isDatabaseReady(db),
  };
}

let dependencies: ReturnType<typeof build> | undefined;

/** Monta as dependências no primeiro uso, para que `next build` não precise de banco. */
export function getDependencies(): ReturnType<typeof build> {
  return (dependencies ??= build());
}
