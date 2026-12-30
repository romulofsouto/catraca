import { and, eq, lte } from "drizzle-orm";
import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { Session } from "@/src/domain/session/session.entity";
import type { SessionId } from "@/src/domain/session/session-id.vo";
import type { SessionRepository } from "@/src/domain/session/session.repository";
import type { Database } from "@/src/infra/persistence/database";
import { sessions } from "@/src/infra/persistence/schema/sessions";
import { SessionMapper } from "./session.mapper";

export class SessionDrizzleRepository implements SessionRepository {
  constructor(private readonly db: Database) {}

  async findById(id: SessionId): Promise<Session | null> {
    const [row] = await this.db.select().from(sessions).where(eq(sessions.id, id.value));
    return row ? SessionMapper.toDomain(row) : null;
  }

  async save(session: Session): Promise<void> {
    const row = SessionMapper.toRow(session);
    await this.db
      .insert(sessions)
      .values(row)
      .onConflictDoUpdate({
        target: sessions.id,
        set: { tokenHash: row.tokenHash, expiresAt: row.expiresAt },
      });
  }

  async delete(id: SessionId): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.id, id.value));
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }

  async deleteExpiredByAccount(accountId: AccountId, now: Date): Promise<void> {
    await this.db
      .delete(sessions)
      .where(and(eq(sessions.accountId, accountId.value), lte(sessions.expiresAt, now)));
  }
}
