import { AccountId } from "@/src/domain/account/account-id.vo";
import type { Account } from "@/src/domain/account/account.entity";
import type { AccountRepository } from "@/src/domain/account/account.repository";
import { Email } from "@/src/domain/account/email.vo";
import { InvalidCredentialsError, InvalidEmailError } from "@/src/domain/account/errors";
import type { PasswordHasher } from "@/src/domain/account/password-hasher.gateway";
import { Session } from "@/src/domain/session/session.entity";
import type { SessionRepository } from "@/src/domain/session/session.repository";
import type {
  AuthenticateAccountInput,
  AuthenticateAccountOutput,
} from "./authenticate-account.dto";

export class AuthenticateAccountUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly sessions: SessionRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: AuthenticateAccountInput): Promise<AuthenticateAccountOutput> {
    const account = await this.findAccount(input.email);
    // Verifica mesmo sem conta, para o tempo de resposta não revelar e-mails cadastrados.
    const matches = await this.passwordHasher.verify(
      input.password,
      account?.passwordHash ?? null,
    );
    if (!account || !matches) throw new InvalidCredentialsError();

    const { session, token } = Session.create(account.id);
    await this.sessions.deleteExpiredByAccount(AccountId.from(account.id), session.createdAt);
    await this.sessions.save(session);
    return { role: account.role, sessionToken: token.value };
  }

  private async findAccount(rawEmail: string): Promise<Account | null> {
    let email: Email;
    try {
      email = Email.create(rawEmail);
    } catch (error) {
      if (error instanceof InvalidEmailError) return null;
      throw error;
    }
    return this.accounts.findByEmail(email);
  }
}
