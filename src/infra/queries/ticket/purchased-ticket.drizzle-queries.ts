import { desc, eq } from "drizzle-orm";
import type { AccountId } from "@/src/domain/account/account-id.vo";
import type {
  PurchasedTicket,
  PurchasedTicketQueries,
} from "@/src/domain/ticket/purchased-ticket.queries";
import type { Database } from "@/src/infra/persistence/database";
import { events } from "@/src/infra/persistence/schema/events";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { currentDatabase } from "@/src/infra/persistence/transaction-context";

export class PurchasedTicketDrizzleQueries implements PurchasedTicketQueries {
  constructor(private readonly db: Database) {}

  async listByAccount(accountId: AccountId): Promise<PurchasedTicket[]> {
    return currentDatabase(this.db)
      .select({
        eventName: events.name,
        startsAt: events.startsAt,
        code: tickets.code,
        status: tickets.status,
      })
      .from(tickets)
      .innerJoin(events, eq(events.id, tickets.eventId))
      .where(eq(tickets.accountId, accountId.value))
      .orderBy(desc(tickets.purchasedAt), desc(tickets.id));
  }
}
