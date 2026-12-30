import type { EventId } from "@/src/domain/event/event-id.vo";
import type { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import type { Ticket } from "@/src/domain/ticket/ticket.entity";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";

export class TicketInMemoryRepository implements TicketRepository {
  readonly items = new Map<string, Ticket>();

  async findById(id: TicketId): Promise<Ticket | null> {
    return this.items.get(id.value) ?? null;
  }

  async save(ticket: Ticket): Promise<void> {
    this.items.set(ticket.id, ticket);
  }

  async countOccupied(eventId: EventId): Promise<number> {
    return [...this.items.values()].filter(
      (ticket) => ticket.eventId === eventId.value && ticket.occupiesSeat,
    ).length;
  }
}
