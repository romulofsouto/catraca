import type { AccountId } from "@/src/domain/account/account-id.vo";
import type {
  PurchasedTicket,
  PurchasedTicketQueries,
} from "@/src/domain/ticket/purchased-ticket.queries";
import type { EventInMemoryRepository } from "@/src/infra/repository/event/event.in-memory-repository";
import type { TicketInMemoryRepository } from "@/src/infra/repository/ticket/ticket.in-memory-repository";

export class PurchasedTicketInMemoryQueries implements PurchasedTicketQueries {
  constructor(
    private readonly tickets: TicketInMemoryRepository,
    private readonly events: EventInMemoryRepository,
  ) {}

  async listByAccount(accountId: AccountId): Promise<PurchasedTicket[]> {
    return [...this.tickets.items.values()]
      .filter((ticket) => ticket.accountId === accountId.value)
      .sort(
        (a, b) => b.purchasedAt.getTime() - a.purchasedAt.getTime() || (a.id < b.id ? 1 : -1),
      )
      .flatMap(({ eventId, code, status }) => {
        const event = this.events.items.get(eventId);
        return event ? [{ eventName: event.name, startsAt: event.startsAt, code, status }] : [];
      });
  }
}
