import type { Pool } from "pg";
import { getEnv } from "@/src/config/env";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { createDatabase, createPool, isDatabaseReady } from "@/src/infra/persistence/database";
import { SessionDrizzleQueries } from "@/src/infra/queries/session/session.drizzle-queries";
import { AccountDrizzleRepository } from "@/src/infra/repository/account/account.drizzle-repository";
import { SessionDrizzleRepository } from "@/src/infra/repository/session/session.drizzle-repository";
import { AuthenticateAccountUseCase } from "@/src/usecase/account/authenticate-account.usecase";
import { RegisterAccountUseCase } from "@/src/usecase/account/register-account.usecase";
import { EndSessionUseCase } from "@/src/usecase/session/end-session.usecase";
import { GetCurrentAccountUseCase } from "@/src/usecase/session/get-current-account.usecase";

/**
 * O Next.js pode carregar este módulo mais de uma vez no mesmo processo. O pool
 * fica em `globalThis` para que as cópias dividam as mesmas conexões.
 */
const shared = globalThis as typeof globalThis & { catracaPool?: Pool };

function build() {
  const pool = (shared.catracaPool ??= createPool(getEnv().databaseUrl));
  const db = createDatabase(pool);

  const accounts = new AccountDrizzleRepository(db);
  const sessions = new SessionDrizzleRepository(db);
  const passwordHasher = new ScryptPasswordHasherGateway();

  return {
    isDatabaseReady: () => isDatabaseReady(db),
    registerAccount: new RegisterAccountUseCase(accounts, sessions, passwordHasher),
    authenticateAccount: new AuthenticateAccountUseCase(accounts, sessions, passwordHasher),
    getCurrentAccount: new GetCurrentAccountUseCase(new SessionDrizzleQueries(db)),
    endSession: new EndSessionUseCase(sessions),
  };
}

let dependencies: ReturnType<typeof build> | undefined;

/** Monta as dependências no primeiro uso, para que `next build` não precise de banco. */
export function getDependencies(): ReturnType<typeof build> {
  return (dependencies ??= build());
}
