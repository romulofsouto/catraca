import { Session } from "@/src/domain/session/session.entity";
import type { sessions } from "@/src/infra/persistence/schema/sessions";

export class SessionMapper {
  static toDomain(row: typeof sessions.$inferSelect): Session {
    return Session.restore(row);
  }

  static toRow(session: Session): typeof sessions.$inferInsert {
    return {
      id: session.id,
      accountId: session.accountId,
      tokenHash: session.tokenHash,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
    };
  }
}
