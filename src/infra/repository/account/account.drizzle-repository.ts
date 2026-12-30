import { eq } from "drizzle-orm";
import type { Account } from "@/src/domain/account/account.entity";
import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { AccountRepository } from "@/src/domain/account/account.repository";
import type { Email } from "@/src/domain/account/email.vo";
import { EmailAlreadyRegisteredError } from "@/src/domain/account/errors";
import type { Database } from "@/src/infra/persistence/database";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { AccountMapper } from "./account.mapper";

/** O Drizzle guarda o erro do PostgreSQL em `cause`. */
function isDuplicateEmail(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return (cause as { constraint?: string } | undefined)?.constraint === "accounts_email_key";
}

export class AccountDrizzleRepository implements AccountRepository {
  constructor(private readonly db: Database) {}

  async findById(id: AccountId): Promise<Account | null> {
    const [row] = await this.db.select().from(accounts).where(eq(accounts.id, id.value));
    return row ? AccountMapper.toDomain(row) : null;
  }

  async findByEmail(email: Email): Promise<Account | null> {
    const [row] = await this.db.select().from(accounts).where(eq(accounts.email, email.value));
    return row ? AccountMapper.toDomain(row) : null;
  }

  async save(account: Account): Promise<void> {
    const row = AccountMapper.toRow(account);
    try {
      await this.db
        .insert(accounts)
        .values(row)
        .onConflictDoUpdate({
          target: accounts.id,
          set: {
            name: row.name,
            email: row.email,
            passwordHash: row.passwordHash,
            role: row.role,
          },
        });
    } catch (error) {
      if (isDuplicateEmail(error)) throw new EmailAlreadyRegisteredError();
      throw error;
    }
  }

  async delete(id: AccountId): Promise<void> {
    await this.db.delete(accounts).where(eq(accounts.id, id.value));
  }
}
