import type { EventId } from "@/src/domain/event/event-id.vo";
import type { Event } from "@/src/domain/event/event.entity";
import type { EventRepository } from "@/src/domain/event/event.repository";

export class EventInMemoryRepository implements EventRepository {
  readonly items = new Map<string, Event>();

  async findByIdForUpdate(id: EventId): Promise<Event | null> {
    return this.items.get(id.value) ?? null;
  }

  async save(event: Event): Promise<void> {
    this.items.set(event.id, event);
  }
}
