import { createHash, randomUUID } from "node:crypto";
import type { PasswordHasher } from "@/src/domain/account/password-hasher.gateway";
import type { Database } from "./database";
import { accounts } from "./schema/accounts";
import { partnerKeys } from "./schema/partner-keys";

const SEED_PASSWORD = "catraca123";
const PARTNER_NAME = "Parceiro local";

const SEED_ACCOUNTS = [
  { name: "Carla Lima", email: "organizador.a@catraca.test", role: "organizer" },
  { name: "Diego Rocha", email: "organizador.b@catraca.test", role: "organizer" },
  { name: "Ana Souza", email: "participante@catraca.test", role: "participant" },
] as const;

/** Pode rodar quantas vezes for preciso: contas existentes não mudam e a chave é única por nome. */
export async function seedDatabase(
  db: Database,
  passwordHasher: PasswordHasher,
  partnerApiKey: string,
): Promise<void> {
  const rows = await Promise.all(
    SEED_ACCOUNTS.map(async (account) => ({
      ...account,
      id: randomUUID(),
      passwordHash: await passwordHasher.hash(SEED_PASSWORD),
    })),
  );
  await db.insert(accounts).values(rows).onConflictDoNothing({ target: accounts.email });

  const keyHash = createHash("sha256").update(partnerApiKey).digest("hex");
  await db
    .insert(partnerKeys)
    .values({ id: randomUUID(), name: PARTNER_NAME, keyHash })
    .onConflictDoUpdate({ target: partnerKeys.name, set: { keyHash } });
}
