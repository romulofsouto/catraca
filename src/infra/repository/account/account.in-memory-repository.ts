import type { Account } from "@/src/domain/account/account.entity";
import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { AccountRepository } from "@/src/domain/account/account.repository";
import type { Email } from "@/src/domain/account/email.vo";
import { EmailAlreadyRegisteredError } from "@/src/domain/account/errors";

export class AccountInMemoryRepository implements AccountRepository {
  readonly items = new Map<string, Account>();

  async findById(id: AccountId): Promise<Account | null> {
    return this.items.get(id.value) ?? null;
  }

  async findByEmail(email: Email): Promise<Account | null> {
    return [...this.items.values()].find((item) => item.email === email.value) ?? null;
  }

  async save(account: Account): Promise<void> {
    const taken = [...this.items.values()].some(
      (item) => item.email === account.email && item.id !== account.id,
    );
    if (taken) throw new EmailAlreadyRegisteredError();
    this.items.set(account.id, account);
  }

  async delete(id: AccountId): Promise<void> {
    this.items.delete(id.value);
  }
}
