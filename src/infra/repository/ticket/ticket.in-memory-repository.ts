import type { EventId } from "@/src/domain/event/event-id.vo";
import type { TicketCode } from "@/src/domain/ticket/ticket-code.vo";
import type { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import { STATUS_AFTER_EVENT_CANCELLATION } from "@/src/domain/ticket/ticket-status.vo";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";

export class TicketInMemoryRepository implements TicketRepository {
  readonly items = new Map<string, Ticket>();

  async findById(id: TicketId): Promise<Ticket | null> {
    return this.items.get(id.value) ?? null;
  }

  async findByCode(eventId: EventId, code: TicketCode): Promise<Ticket | null> {
    return (
      [...this.items.values()].find(
        (ticket) => ticket.eventId === eventId.value && ticket.code === code.value,
      ) ?? null
    );
  }

  async save(ticket: Ticket): Promise<void> {
    this.items.set(ticket.id, ticket);
  }

  async countOccupied(eventId: EventId): Promise<number> {
    return [...this.items.values()].filter(
      (ticket) => ticket.eventId === eventId.value && ticket.occupiesSeat,
    ).length;
  }

  async cancelByEvent(eventId: EventId): Promise<void> {
    for (const ticket of this.items.values()) {
      const status = STATUS_AFTER_EVENT_CANCELLATION[ticket.status];
      if (ticket.eventId !== eventId.value || !status) continue;
      const { id, code, accountId, buyerEmail, pricePaidCents, purchasedAt, checkedInAt } = ticket;
      this.items.set(
        id,
        Ticket.restore({
          id,
          eventId: eventId.value,
          code,
          accountId,
          buyerEmail,
          status,
          pricePaidCents,
          purchasedAt,
          checkedInAt,
        }),
      );
    }
  }
}
