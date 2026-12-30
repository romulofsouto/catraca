import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Account } from "@/src/domain/account/account.entity";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { AccountName } from "@/src/domain/account/account-name.vo";
import { Email } from "@/src/domain/account/email.vo";
import { EmailAlreadyRegisteredError } from "@/src/domain/account/errors";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { AccountDrizzleRepository } from "@/src/infra/repository/account/account.drizzle-repository";
import { SessionDrizzleRepository } from "@/src/infra/repository/session/session.drizzle-repository";
import { RegisterAccountUseCase } from "@/src/usecase/account/register-account.usecase";
import { createTestDatabase } from "./test-database";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let repository: AccountDrizzleRepository;
let register: RegisterAccountUseCase;

beforeAll(async () => {
  database = await createTestDatabase();
  repository = new AccountDrizzleRepository(database.db);
  register = new RegisterAccountUseCase(
    repository,
    new SessionDrizzleRepository(database.db),
    new ScryptPasswordHasherGateway(),
  );
});

afterAll(() => database?.drop());

function newAccount(email: string): Account {
  return Account.create({
    name: AccountName.create("Ana Souza"),
    email: Email.create(email),
    passwordHash: "hash",
  });
}

describe("contas no PostgreSQL", () => {
  it("salva, encontra por id e por email, e apaga", async () => {
    const account = newAccount("ciclo@exemplo.com");
    const id = AccountId.from(account.id);
    await repository.save(account);
    await repository.save(account);

    for (const found of [
      await repository.findById(id),
      await repository.findByEmail(Email.create("CICLO@exemplo.com")),
    ]) {
      expect(found).toMatchObject({
        id: account.id,
        name: "Ana Souza",
        email: "ciclo@exemplo.com",
        role: "participant",
        passwordHash: "hash",
        createdAt: account.createdAt,
      });
    }

    await repository.delete(id);
    await expect(repository.findById(id)).resolves.toBeNull();
  });

  it("save recusa outra conta com o mesmo email", async () => {
    await repository.save(newAccount("repetido@exemplo.com"));
    await expect(repository.save(newAccount("repetido@exemplo.com"))).rejects.toThrow(
      EmailAlreadyRegisteredError,
    );
  });

  it("cadastros simultaneos com o mesmo email criam uma conta", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        register.execute({ name: "Ana", email: "corrida@exemplo.com", password: "catraca123" }),
      ),
    );

    const refused = results.filter((result) => result.status === "rejected");
    expect(refused).toHaveLength(9);
    for (const { reason } of refused) expect(reason).toBeInstanceOf(EmailAlreadyRegisteredError);
    const rows = await database.db
      .select()
      .from(accounts)
      .where(eq(accounts.email, "corrida@exemplo.com"));
    expect(rows).toHaveLength(1);
  });

  it("senha fica somente como hash", async () => {
    const password = "senha-secreta";
    await register.execute({ name: "Um", email: "um@exemplo.com", password });
    await register.execute({ name: "Dois", email: "dois@exemplo.com", password });

    const rows = await database.db.select().from(accounts);
    expect(JSON.stringify(rows)).not.toContain(password);
    const hashes = rows
      .filter((row) => ["um@exemplo.com", "dois@exemplo.com"].includes(row.email))
      .map((row) => row.passwordHash);
    expect(new Set(hashes).size).toBe(2);
  });

  it("o banco recusa email em maiusculas e papel desconhecido", async () => {
    const row = { id: AccountId.generate().value, name: "X", passwordHash: "x" };
    await expect(
      database.db.insert(accounts).values({ ...row, email: "X@exemplo.com", role: "participant" }),
    ).rejects.toMatchObject({ cause: { constraint: "accounts_email_lower_check" } });
    await expect(
      database.db
        .insert(accounts)
        .values({ ...row, email: "x@exemplo.com", role: "admin" as "participant" }),
    ).rejects.toMatchObject({ cause: { constraint: "accounts_role_check" } });
  });
});
