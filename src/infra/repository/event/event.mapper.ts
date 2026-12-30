import { Event } from "@/src/domain/event/event.entity";
import type { events } from "@/src/infra/persistence/schema/events";

export class EventMapper {
  static toDomain(row: typeof events.$inferSelect): Event {
    return Event.restore(row);
  }

  static toRow(event: Event): typeof events.$inferInsert {
    return {
      id: event.id,
      ownerId: event.ownerId,
      name: event.name,
      startsAt: event.startsAt,
      location: event.location,
      capacity: event.capacity,
      priceCents: event.priceCents,
      status: event.status,
      createdAt: event.createdAt,
    };
  }
}
