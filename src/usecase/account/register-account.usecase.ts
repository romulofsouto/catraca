import { DomainError } from "@/src/domain/_shared/errors";
import { AccountName } from "@/src/domain/account/account-name.vo";
import { Account } from "@/src/domain/account/account.entity";
import type { AccountRepository } from "@/src/domain/account/account.repository";
import { Email } from "@/src/domain/account/email.vo";
import {
  EmailAlreadyRegisteredError,
  InvalidRegistrationError,
} from "@/src/domain/account/errors";
import type { PasswordHasher } from "@/src/domain/account/password-hasher.gateway";
import { PlainPassword } from "@/src/domain/account/plain-password.vo";
import { Session } from "@/src/domain/session/session.entity";
import type { SessionRepository } from "@/src/domain/session/session.repository";
import type { RegisterAccountInput, RegisterAccountOutput } from "./register-account.dto";

export class RegisterAccountUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly sessions: SessionRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: RegisterAccountInput): Promise<RegisterAccountOutput> {
    const { name, email, password } = this.parse(input);
    if (await this.accounts.findByEmail(email)) throw new EmailAlreadyRegisteredError();

    const passwordHash = await this.passwordHasher.hash(password.value);
    const account = Account.create({ name, email, passwordHash });
    // Em cadastros simultâneos, o índice único decide e `save` recusa o segundo.
    await this.accounts.save(account);

    // Fora de uma transação: se a sessão falhar, a conta continua válida para login.
    const { session, token } = Session.create(account.id);
    await this.sessions.save(session);
    return { role: account.role, sessionToken: token.value };
  }

  private parse(input: RegisterAccountInput) {
    const errors: DomainError[] = [];
    const collect = <T>(create: () => T): T | undefined => {
      try {
        return create();
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        errors.push(error);
      }
    };

    const name = collect(() => AccountName.create(input.name));
    const email = collect(() => Email.create(input.email));
    const password = collect(() => PlainPassword.create(input.password));
    if (!name || !email || !password) throw new InvalidRegistrationError(errors);
    return { name, email, password };
  }
}
