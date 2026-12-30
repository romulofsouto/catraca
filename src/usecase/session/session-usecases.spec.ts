import { beforeEach, describe, expect, it } from "vitest";
import { Account } from "@/src/domain/account/account.entity";
import { AccountName } from "@/src/domain/account/account-name.vo";
import { Email } from "@/src/domain/account/email.vo";
import { Session } from "@/src/domain/session/session.entity";
import { SessionInMemoryQueries } from "@/src/infra/queries/session/session.in-memory-queries";
import { AccountInMemoryRepository } from "@/src/infra/repository/account/account.in-memory-repository";
import { SessionInMemoryRepository } from "@/src/infra/repository/session/session.in-memory-repository";
import { EndSessionUseCase } from "./end-session.usecase";
import { GetCurrentAccountUseCase } from "./get-current-account.usecase";

const accounts = new AccountInMemoryRepository();
const sessions = new SessionInMemoryRepository();
const getCurrentAccount = new GetCurrentAccountUseCase(
  new SessionInMemoryQueries(accounts, sessions),
);
const endSession = new EndSessionUseCase(sessions);

const account = Account.create({
  name: AccountName.create("Ana Souza"),
  email: Email.create("ana@exemplo.com"),
  passwordHash: "hash",
});

async function openSession(createdAt?: Date): Promise<string> {
  const { session, token } = Session.create(account.id, createdAt);
  await sessions.save(session);
  return token.value;
}

beforeEach(async () => {
  sessions.items.clear();
  await accounts.save(account);
});

describe("GetCurrentAccountUseCase", () => {
  it("sessao valida identifica a conta sem expor email nem hash", async () => {
    const sessionToken = await openSession();
    await expect(getCurrentAccount.execute({ sessionToken })).resolves.toEqual({
      id: account.id,
      name: "Ana Souza",
      role: "participant",
    });
  });

  it("sessao vencida nao identifica conta", async () => {
    const sessionToken = await openSession(new Date(Date.now() - 8 * 24 * 60 * 60 * 1000));
    await expect(getCurrentAccount.execute({ sessionToken })).resolves.toBeNull();
  });

  it.each(["", "mal formado", "a".repeat(43)])("token %j e tratado como visitante", async (raw) => {
    await openSession();
    await expect(getCurrentAccount.execute({ sessionToken: raw })).resolves.toBeNull();
  });
});

describe("EndSessionUseCase", () => {
  it("sair encerra somente a sessao informada", async () => {
    const ended = await openSession();
    const kept = await openSession();

    await endSession.execute({ sessionToken: ended });
    await endSession.execute({ sessionToken: "mal formado" });

    await expect(getCurrentAccount.execute({ sessionToken: ended })).resolves.toBeNull();
    await expect(getCurrentAccount.execute({ sessionToken: kept })).resolves.not.toBeNull();
  });
});
