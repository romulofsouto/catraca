import type { CurrentAccount, SessionQueries } from "@/src/domain/session/session.queries";
import type { AccountInMemoryRepository } from "@/src/infra/repository/account/account.in-memory-repository";
import type { SessionInMemoryRepository } from "@/src/infra/repository/session/session.in-memory-repository";

export class SessionInMemoryQueries implements SessionQueries {
  constructor(
    private readonly accounts: AccountInMemoryRepository,
    private readonly sessions: SessionInMemoryRepository,
  ) {}

  async findCurrentAccount(tokenHash: string, now: Date): Promise<CurrentAccount | null> {
    const session = [...this.sessions.items.values()].find(
      (item) => item.tokenHash === tokenHash && !item.isExpired(now),
    );
    const account = session && this.accounts.items.get(session.accountId);
    return account ? { id: account.id, name: account.name, role: account.role } : null;
  }
}
