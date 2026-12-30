import { Account } from "@/src/domain/account/account.entity";
import type { accounts } from "@/src/infra/persistence/schema/accounts";

export class AccountMapper {
  static toDomain(row: typeof accounts.$inferSelect): Account {
    return Account.restore(row);
  }

  static toRow(account: Account): typeof accounts.$inferInsert {
    return {
      id: account.id,
      name: account.name,
      email: account.email,
      passwordHash: account.passwordHash,
      role: account.role,
      createdAt: account.createdAt,
    };
  }
}
