import type { Account } from "./account.entity";
import type { AccountId } from "./account-id.vo";
import type { Email } from "./email.vo";

export interface AccountRepository {
  findById(id: AccountId): Promise<Account | null>;
  findByEmail(email: Email): Promise<Account | null>;
  /** Lança `EmailAlreadyRegisteredError` se outra conta já usa o e-mail. */
  save(account: Account): Promise<void>;
  delete(id: AccountId): Promise<void>;
}
