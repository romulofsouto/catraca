import { beforeEach, describe, expect, it } from "vitest";
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidRegistrationError,
} from "@/src/domain/account/errors";
import type { PasswordHasher } from "@/src/domain/account/password-hasher.gateway";
import { Session } from "@/src/domain/session/session.entity";
import { AccountInMemoryRepository } from "@/src/infra/repository/account/account.in-memory-repository";
import { SessionInMemoryRepository } from "@/src/infra/repository/session/session.in-memory-repository";
import { AuthenticateAccountUseCase } from "./authenticate-account.usecase";
import { RegisterAccountUseCase } from "./register-account.usecase";

class FakePasswordHasher implements PasswordHasher {
  readonly verified: (string | null)[] = [];

  async hash(password: string): Promise<string> {
    return `hash:${password}`;
  }

  async verify(password: string, hash: string | null): Promise<boolean> {
    this.verified.push(hash);
    return hash === `hash:${password}`;
  }
}

const ANA = { name: "Ana Souza", email: "ana@exemplo.com", password: "catraca123" };

let accounts: AccountInMemoryRepository;
let sessions: SessionInMemoryRepository;
let hasher: FakePasswordHasher;
let register: RegisterAccountUseCase;
let authenticate: AuthenticateAccountUseCase;

beforeEach(() => {
  accounts = new AccountInMemoryRepository();
  sessions = new SessionInMemoryRepository();
  hasher = new FakePasswordHasher();
  register = new RegisterAccountUseCase(accounts, sessions, hasher);
  authenticate = new AuthenticateAccountUseCase(accounts, sessions, hasher);
});

describe("RegisterAccountUseCase", () => {
  it("cadastro sempre cria participante", async () => {
    const input = { ...ANA, role: "organizer" };
    const output = await register.execute(input);

    expect(output.role).toBe("participant");
    const [account] = accounts.items.values();
    expect(account).toMatchObject({ name: ANA.name, email: ANA.email, role: "participant" });
    expect(account.passwordHash).toBe(`hash:${ANA.password}`);
    expect([...sessions.items.values()][0].accountId).toBe(account.id);
  });

  it("cadastro recusa email repetido", async () => {
    await register.execute(ANA);

    await expect(register.execute({ ...ANA, email: "ANA@Exemplo.com" })).rejects.toThrow(
      EmailAlreadyRegisteredError,
    );
    expect(accounts.items.size).toBe(1);
    expect(sessions.items.size).toBe(1);
  });

  it("cadastro informa todos os campos invalidos de uma vez", async () => {
    const error = await register
      .execute({ name: " ", email: "ana@", password: "1234567" })
      .catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(InvalidRegistrationError);
    expect((error as InvalidRegistrationError).errors.map(({ code }) => code)).toEqual([
      "INVALID_ACCOUNT_NAME",
      "INVALID_EMAIL",
      "INVALID_PASSWORD",
    ]);
    expect(accounts.items.size).toBe(0);
  });

  it("conta continua valida quando a sessao nao pode ser criada", async () => {
    const save = sessions.save;
    sessions.save = () => Promise.reject(new Error("sem banco"));
    await expect(register.execute(ANA)).rejects.toThrow("sem banco");

    sessions.save = save;
    await expect(authenticate.execute(ANA)).resolves.toMatchObject({ role: "participant" });
  });
});

describe("AuthenticateAccountUseCase", () => {
  it("login aceita o email em outra caixa e abre uma sessao", async () => {
    await register.execute(ANA);
    const output = await authenticate.execute({ ...ANA, email: " ANA@exemplo.com" });

    expect(output.role).toBe("participant");
    expect(output.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(sessions.items.size).toBe(2);
  });

  it("login falha igual para email desconhecido e senha errada", async () => {
    await register.execute(ANA);
    const attempts = [
      { ...ANA, password: "outrasenha" },
      { ...ANA, email: "ninguem@exemplo.com" },
      { ...ANA, email: "mal formado" },
      { email: "", password: "" },
    ];

    for (const attempt of attempts) {
      await expect(authenticate.execute(attempt)).rejects.toThrow(InvalidCredentialsError);
    }
    expect(hasher.verified).toEqual([`hash:${ANA.password}`, null, null, null]);
    expect(sessions.items.size).toBe(1);
  });

  it("login remove as sessoes vencidas da conta", async () => {
    await register.execute(ANA);
    const [account] = accounts.items.values();
    const { session: expired } = Session.create(account.id, new Date("2020-01-01"));
    await sessions.save(expired);

    await authenticate.execute(ANA);
    expect(sessions.items.has(expired.id)).toBe(false);
    expect(sessions.items.size).toBe(2);
  });
});
