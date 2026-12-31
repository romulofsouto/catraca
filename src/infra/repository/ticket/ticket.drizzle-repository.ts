import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { EventId } from "@/src/domain/event/event-id.vo";
import type { TicketCode } from "@/src/domain/ticket/ticket-code.vo";
import type { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import {
  OCCUPYING_STATUSES,
  STATUS_AFTER_EVENT_CANCELLATION,
  type TicketStatusName,
} from "@/src/domain/ticket/ticket-status.vo";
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

  async findByCode(eventId: EventId, code: TicketCode): Promise<Ticket | null> {
    const [row] = await currentDatabase(this.db)
      .select()
      .from(tickets)
      .where(and(eq(tickets.eventId, eventId.value), eq(tickets.code, code.value)));
    return row ? TicketMapper.toDomain(row) : null;
  }

  /** Depois da compra, só mudam o estado do ingresso e a hora do check-in. */
  async save(ticket: Ticket): Promise<void> {
    const row = TicketMapper.toRow(ticket);
    await currentDatabase(this.db)
      .insert(tickets)
      .values(row)
      .onConflictDoUpdate({
        target: tickets.id,
        set: { status: row.status, checkedInAt: row.checkedInAt },
      });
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

  /** Um só comando: o evento pode ter 100.000 ingressos, e o bloqueio dura até o fim dele. */
  async cancelByEvent(eventId: EventId): Promise<void> {
    const changes = Object.entries(STATUS_AFTER_EVENT_CANCELLATION);
    const cases = changes.map(([before, after]) => sql`when ${before} then ${after}`);
    await currentDatabase(this.db)
      .update(tickets)
      .set({ status: sql`case ${tickets.status} ${sql.join(cases, sql` `)} end` })
      .where(
        and(
          eq(tickets.eventId, eventId.value),
          inArray(
            tickets.status,
            changes.map(([before]) => before as TicketStatusName),
          ),
        ),
      );
  }
}
