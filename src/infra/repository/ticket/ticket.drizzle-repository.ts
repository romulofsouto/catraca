import { and, count, eq, inArray } from "drizzle-orm";
import type { EventId } from "@/src/domain/event/event-id.vo";
import type { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import { OCCUPYING_STATUSES } from "@/src/domain/ticket/ticket-status.vo";
import type { Ticket } from "@/src/domain/ticket/ticket.entity";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import type { Database } from "@/src/infra/persistence/database";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { currentDatabase } from "@/src/infra/persistence/transaction-context";
import { TicketMapper } from "./ticket.mapper";

export class TicketDrizzleRepository implements TicketRepository {
  constructor(private readonly db: Database) {}

  async findById(id: TicketId): Promise<Ticket | null> {
    const [row] = await currentDatabase(this.db)
      .select()
      .from(tickets)
      .where(eq(tickets.id, id.value));
    return row ? TicketMapper.toDomain(row) : null;
  }

  /** Depois da compra, só o estado do ingresso muda. */
  async save(ticket: Ticket): Promise<void> {
    const row = TicketMapper.toRow(ticket);
    await currentDatabase(this.db)
      .insert(tickets)
      .values(row)
      .onConflictDoUpdate({ target: tickets.id, set: { status: row.status } });
  }

  async countOccupied(eventId: EventId): Promise<number> {
    const [row] = await currentDatabase(this.db)
      .select({ occupied: count() })
      .from(tickets)
      .where(
        and(eq(tickets.eventId, eventId.value), inArray(tickets.status, [...OCCUPYING_STATUSES])),
      );
    return row.occupied;
  }
}
