import { and, count, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { EventId } from "@/src/domain/event/event-id.vo";
import type {
  EventOnSale,
  EventQueries,
  ManagedEvent,
  OwnedEvent,
} from "@/src/domain/event/event.queries";
import { OCCUPYING_STATUSES } from "@/src/domain/ticket/ticket-status.vo";
import type { Database } from "@/src/infra/persistence/database";
import { events } from "@/src/infra/persistence/schema/events";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { currentDatabase } from "@/src/infra/persistence/transaction-context";

const EVENT_COLUMNS = {
  id: events.id,
  name: events.name,
  startsAt: events.startsAt,
  location: events.location,
  priceCents: events.priceCents,
};

/** Conta só as linhas da condição; em um evento sem ingressos, o resultado é zero. */
const countWhere = (condition: SQL) =>
  sql`count(*) filter (where ${condition})`.mapWith(Number);

const IS_CONFIRMED = eq(tickets.status, "confirmed");

const TICKET_TOTALS = {
  confirmed: countWhere(IS_CONFIRMED),
  pending: countWhere(eq(tickets.status, "pending")),
  checkedIn: countWhere(sql`${IS_CONFIRMED} and ${tickets.checkedInAt} is not null`),
  refunded: countWhere(eq(tickets.status, "refunded")),
  // A soma chega como texto, porque passa de 32 bits; um número a representa sem perda.
  revenueCents:
    sql`coalesce(sum(${tickets.pricePaidCents}) filter (where ${IS_CONFIRMED}), 0)`.mapWith(Number),
};

const IS_ON_SALE = eq(events.status, "published");

export class EventDrizzleQueries implements EventQueries {
  constructor(private readonly db: Database) {}

  async listOnSale(): Promise<EventOnSale[]> {
    return this.selectOnSale()
      .where(IS_ON_SALE)
      .orderBy(events.startsAt, events.id);
  }

  async findOnSale(id: EventId): Promise<EventOnSale | null> {
    const [row] = await this.selectOnSale().where(and(eq(events.id, id.value), IS_ON_SALE));
    return row ?? null;
  }

  async listByOwner(ownerId: AccountId): Promise<OwnedEvent[]> {
    return currentDatabase(this.db)
      .select({
        id: events.id,
        name: events.name,
        startsAt: events.startsAt,
        status: events.status,
      })
      .from(events)
      .where(eq(events.ownerId, ownerId.value))
      .orderBy(events.startsAt, events.id);
  }

  async findByOwner(id: EventId, ownerId: AccountId): Promise<ManagedEvent | null> {
    // Uma só instrução, para o estado do evento e os ingressos serem do mesmo momento.
    const [row] = await currentDatabase(this.db)
      .select({
        ...EVENT_COLUMNS,
        capacity: events.capacity,
        status: events.status,
        tickets: TICKET_TOTALS,
      })
      .from(events)
      .leftJoin(tickets, eq(tickets.eventId, events.id))
      .where(and(eq(events.id, id.value), eq(events.ownerId, ownerId.value)))
      .groupBy(events.id);
    return row ?? null;
  }

  private selectOnSale() {
    const db = currentDatabase(this.db);
    const occupied = db
      .select({ eventId: tickets.eventId, seats: count().as("seats") })
      .from(tickets)
      .where(inArray(tickets.status, [...OCCUPYING_STATUSES]))
      .groupBy(tickets.eventId)
      .as("occupied");
    return db
      .select({
        ...EVENT_COLUMNS,
        availableSeats: sql`${events.capacity} - coalesce(${occupied.seats}, 0)`.mapWith(Number),
      })
      .from(events)
      .leftJoin(occupied, eq(occupied.eventId, events.id));
  }
}
