import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { Session } from "@/src/domain/session/session.entity";
import type { SessionId } from "@/src/domain/session/session-id.vo";
import type { SessionRepository } from "@/src/domain/session/session.repository";

export class SessionInMemoryRepository implements SessionRepository {
  readonly items = new Map<string, Session>();

  async findById(id: SessionId): Promise<Session | null> {
    return this.items.get(id.value) ?? null;
  }

  async save(session: Session): Promise<void> {
    this.items.set(session.id, session);
  }

  async delete(id: SessionId): Promise<void> {
    this.items.delete(id.value);
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    this.deleteWhere((session) => session.tokenHash === tokenHash);
  }

  async deleteExpiredByAccount(accountId: AccountId, now: Date): Promise<void> {
    this.deleteWhere((session) => session.accountId === accountId.value && session.isExpired(now));
  }

  private deleteWhere(matches: (session: Session) => boolean): void {
    for (const session of this.items.values()) {
      if (matches(session)) this.items.delete(session.id);
    }
  }
}
