import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { InvalidPartnerKeyError } from "@/src/domain/partner/errors";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { seedDatabase } from "@/src/infra/persistence/seed";
import { PartnerDrizzleQueries } from "@/src/infra/queries/partner/partner.drizzle-queries";
import { AuthenticatePartnerUseCase } from "@/src/usecase/partner/authenticate-partner.usecase";
import { PARTNER_KEY } from "../fixtures/partner";
import { createTestDatabase } from "./test-database";

const hasher = new ScryptPasswordHasherGateway();

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let authenticate: AuthenticatePartnerUseCase;

beforeAll(async () => {
  database = await createTestDatabase();
  authenticate = new AuthenticatePartnerUseCase(new PartnerDrizzleQueries(database.db));
});

afterAll(() => database?.drop());

const accepts = async (key: string) => {
  await expect(authenticate.execute({ key })).resolves.toBeUndefined();
};
const refuses = async (key: string) => {
  await expect(authenticate.execute({ key })).rejects.toThrow(InvalidPartnerKeyError);
};

describe("chave de parceiro", () => {
  it("so a chave da seed e aceita", async () => {
    await refuses(PARTNER_KEY);
    await seedDatabase(database.db, hasher, PARTNER_KEY);
    await accepts(PARTNER_KEY);
    for (const key of [`${PARTNER_KEY}x`, PARTNER_KEY.toUpperCase(), "chave-errada"]) {
      await refuses(key);
    }
  });

  it("chave trocada pela seed deixa de valer", async () => {
    await seedDatabase(database.db, hasher, "outra-chave");
    await accepts("outra-chave");
    await refuses(PARTNER_KEY);
  });
});
