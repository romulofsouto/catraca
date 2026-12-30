import { eq } from "drizzle-orm";
import type { EventId } from "@/src/domain/event/event-id.vo";
import type { Event } from "@/src/domain/event/event.entity";
import type { EventRepository } from "@/src/domain/event/event.repository";
import type { Database } from "@/src/infra/persistence/database";
import { events } from "@/src/infra/persistence/schema/events";
import { currentDatabase } from "@/src/infra/persistence/transaction-context";
import { EventMapper } from "./event.mapper";

export class EventDrizzleRepository implements EventRepository {
  constructor(private readonly db: Database) {}

  async findByIdForUpdate(id: EventId): Promise<Event | null> {
    const [row] = await currentDatabase(this.db)
      .select()
      .from(events)
      .where(eq(events.id, id.value))
      .for("update");
    return row ? EventMapper.toDomain(row) : null;
  }

  async save(event: Event): Promise<void> {
    const row = EventMapper.toRow(event);
    await currentDatabase(this.db)
      .insert(events)
      .values(row)
      .onConflictDoUpdate({
        target: events.id,
        set: {
          name: row.name,
          startsAt: row.startsAt,
          location: row.location,
          capacity: row.capacity,
          priceCents: row.priceCents,
          status: row.status,
        },
      });
  }
}
