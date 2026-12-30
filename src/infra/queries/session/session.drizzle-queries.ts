import { and, eq, gt } from "drizzle-orm";
import type { CurrentAccount, SessionQueries } from "@/src/domain/session/session.queries";
import type { Database } from "@/src/infra/persistence/database";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { sessions } from "@/src/infra/persistence/schema/sessions";

export class SessionDrizzleQueries implements SessionQueries {
  constructor(private readonly db: Database) {}

  async findCurrentAccount(tokenHash: string, now: Date): Promise<CurrentAccount | null> {
    const [row] = await this.db
      .select({ id: accounts.id, name: accounts.name, role: accounts.role })
      .from(sessions)
      .innerJoin(accounts, eq(accounts.id, sessions.accountId))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)));
    return row ?? null;
  }
}
