import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { EventId } from "@/src/domain/event/event-id.vo";
import type { Event } from "@/src/domain/event/event.entity";
import type {
  EventOnSale,
  EventQueries,
  ManagedEvent,
  OwnedEvent,
} from "@/src/domain/event/event.queries";
import type { EventInMemoryRepository } from "@/src/infra/repository/event/event.in-memory-repository";

function toEventOnSale({ id, name, startsAt, location, priceCents }: Event): EventOnSale {
  return { id, name, startsAt, location, priceCents };
}

export class EventInMemoryQueries implements EventQueries {
  constructor(private readonly events: EventInMemoryRepository) {}

  async listOnSale(): Promise<EventOnSale[]> {
    return this.select((event) => event.status === "published").map(toEventOnSale);
  }

  async findOnSale(id: EventId): Promise<EventOnSale | null> {
    const event = this.events.items.get(id.value);
    return event?.status === "published" ? toEventOnSale(event) : null;
  }

  async listByOwner(ownerId: AccountId): Promise<OwnedEvent[]> {
    return this.select((event) => event.isOwnedBy(ownerId)).map(
      ({ id, name, startsAt, status }) => ({ id, name, startsAt, status }),
    );
  }

  async findByOwner(id: EventId, ownerId: AccountId): Promise<ManagedEvent | null> {
    const event = this.events.items.get(id.value);
    if (!event?.isOwnedBy(ownerId)) return null;
    return { ...toEventOnSale(event), capacity: event.capacity, status: event.status };
  }

  private select(matches: (event: Event) => boolean): Event[] {
    return [...this.events.items.values()]
      .filter(matches)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || (a.id < b.id ? -1 : 1));
  }
}
