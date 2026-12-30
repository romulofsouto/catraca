import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { partnerKeys } from "@/src/infra/persistence/schema/partner-keys";
import { seedDatabase } from "@/src/infra/persistence/seed";
import { createTestDatabase } from "./test-database";

const hasher = new ScryptPasswordHasherGateway();
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(() => database?.drop());

describe("seed", () => {
  it("seed duas vezes mantem as quantidades", async () => {
    await seedDatabase(database.db, hasher, "chave-de-teste");
    const first = await database.db.select().from(accounts);
    await seedDatabase(database.db, hasher, "chave-de-teste");
    const second = await database.db.select().from(accounts);

    expect(second).toEqual(first);
    expect(second.filter((row) => row.role === "organizer")).toHaveLength(2);
    expect(second.filter((row) => row.role === "participant")).toHaveLength(1);
    await expect(hasher.verify("catraca123", second[0].passwordHash)).resolves.toBe(true);

    const keys = await database.db.select().from(partnerKeys);
    expect(keys).toHaveLength(1);
    expect(keys[0].keyHash).toBe(sha256("chave-de-teste"));
  });

  it("trocar a chave de parceiro substitui a anterior", async () => {
    await seedDatabase(database.db, hasher, "outra-chave");
    const keys = await database.db.select().from(partnerKeys);
    expect(keys.map((key) => key.keyHash)).toEqual([sha256("outra-chave")]);
  });
});
