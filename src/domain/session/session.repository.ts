import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { Session } from "./session.entity";
import type { SessionId } from "./session-id.vo";

export interface SessionRepository {
  findById(id: SessionId): Promise<Session | null>;
  save(session: Session): Promise<void>;
  delete(id: SessionId): Promise<void>;
  deleteByTokenHash(tokenHash: string): Promise<void>;
  deleteExpiredByAccount(accountId: AccountId, now: Date): Promise<void>;
}
