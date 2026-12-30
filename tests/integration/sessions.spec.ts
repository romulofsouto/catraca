import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Account } from "@/src/domain/account/account.entity";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { AccountName } from "@/src/domain/account/account-name.vo";
import { Email } from "@/src/domain/account/email.vo";
import { Session } from "@/src/domain/session/session.entity";
import { SessionId } from "@/src/domain/session/session-id.vo";
import { sessions } from "@/src/infra/persistence/schema/sessions";
import { SessionDrizzleQueries } from "@/src/infra/queries/session/session.drizzle-queries";
import { AccountDrizzleRepository } from "@/src/infra/repository/account/account.drizzle-repository";
import { SessionDrizzleRepository } from "@/src/infra/repository/session/session.drizzle-repository";
import { EndSessionUseCase } from "@/src/usecase/session/end-session.usecase";
import { createTestDatabase } from "./test-database";

const NOW = new Date("2026-12-30T12:00:00Z");
const LATER = new Date("2027-01-06T12:00:00Z");

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let accounts: AccountDrizzleRepository;
let repository: SessionDrizzleRepository;
let queries: SessionDrizzleQueries;
let account: Account;

beforeAll(async () => {
  database = await createTestDatabase();
  accounts = new AccountDrizzleRepository(database.db);
  repository = new SessionDrizzleRepository(database.db);
  queries = new SessionDrizzleQueries(database.db);
  account = Account.create({
    name: AccountName.create("Ana Souza"),
    email: Email.create("ana@exemplo.com"),
    passwordHash: "hash",
  });
  await accounts.save(account);
});

afterAll(() => database?.drop());
beforeEach(() => database.db.delete(sessions));

describe("sessões no PostgreSQL", () => {
  it("token da sessao nao fica no banco", async () => {
    const { session, token } = Session.create(account.id, NOW);
    await repository.save(session);

    const rows = await database.db.select().from(sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tokenHash: token.hash, expiresAt: LATER });
    expect(JSON.stringify(rows)).not.toContain(token.value);
  });

  it("consulta devolve a conta ate a sessao vencer", async () => {
    const { session, token } = Session.create(account.id, NOW);
    await repository.save(session);

    await expect(queries.findCurrentAccount(token.hash, NOW)).resolves.toEqual({
      id: account.id,
      name: "Ana Souza",
      role: "participant",
    });
    await expect(queries.findCurrentAccount(token.hash, LATER)).resolves.toBeNull();
    await expect(queries.findCurrentAccount("0".repeat(64), NOW)).resolves.toBeNull();
  });

  it("sair remove a sessao", async () => {
    const { session, token } = Session.create(account.id, NOW);
    await repository.save(session);

    await new EndSessionUseCase(repository).execute({ sessionToken: token.value });
    await expect(database.db.select().from(sessions)).resolves.toHaveLength(0);
  });

  it("encontra e apaga por id", async () => {
    const { session } = Session.create(account.id, NOW);
    const id = SessionId.from(session.id);
    await repository.save(session);

    await expect(repository.findById(id)).resolves.toMatchObject({ accountId: account.id });
    await repository.delete(id);
    await expect(repository.findById(id)).resolves.toBeNull();
  });

  it("remove somente as sessoes vencidas da conta", async () => {
    const { session: expired } = Session.create(account.id, new Date("2026-12-01"));
    const { session: valid } = Session.create(account.id, NOW);
    await repository.save(expired);
    await repository.save(valid);

    await repository.deleteExpiredByAccount(AccountId.from(account.id), NOW);
    const rows = await database.db.select().from(sessions);
    expect(rows.map((row) => row.id)).toEqual([valid.id]);
  });

  it("apagar a conta apaga as sessoes", async () => {
    const other = Account.create({
      name: AccountName.create("Outra"),
      email: Email.create("outra@exemplo.com"),
      passwordHash: "hash",
    });
    await accounts.save(other);
    await repository.save(Session.create(other.id, NOW).session);

    await accounts.delete(AccountId.from(other.id));
    await expect(database.db.select().from(sessions)).resolves.toHaveLength(0);
  });
});
