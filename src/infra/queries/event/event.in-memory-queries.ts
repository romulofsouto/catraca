import type { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { Event } from "@/src/domain/event/event.entity";
import type {
  EventOnSale,
  EventQueries,
  ManagedEvent,
  OwnedEvent,
} from "@/src/domain/event/event.queries";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import type { EventInMemoryRepository } from "@/src/infra/repository/event/event.in-memory-repository";

export class EventInMemoryQueries implements EventQueries {
  constructor(
    private readonly events: EventInMemoryRepository,
    private readonly tickets: TicketRepository,
  ) {}

  async listOnSale(): Promise<EventOnSale[]> {
    return Promise.all(
      this.select((event) => event.isOnSale).map((event) => this.toEventOnSale(event)),
    );
  }

  async findOnSale(id: EventId): Promise<EventOnSale | null> {
    const event = this.events.items.get(id.value);
    return event?.isOnSale ? this.toEventOnSale(event) : null;
  }

  async listByOwner(ownerId: AccountId): Promise<OwnedEvent[]> {
    return this.select((event) => event.isOwnedBy(ownerId)).map(
      ({ id, name, startsAt, status }) => ({ id, name, startsAt, status }),
    );
  }

  async findByOwner(id: EventId, ownerId: AccountId): Promise<ManagedEvent | null> {
    const event = this.events.items.get(id.value);
    if (!event?.isOwnedBy(ownerId)) return null;
    const { name, startsAt, location, capacity, priceCents, status } = event;
    return { id: event.id, name, startsAt, location, capacity, priceCents, status };
  }

  private async toEventOnSale(event: Event): Promise<EventOnSale> {
    const { id, name, startsAt, location, priceCents } = event;
    const occupied = await this.tickets.countOccupied(EventId.from(id));
    return {
      id,
      name,
      startsAt,
      location,
      priceCents,
      availableSeats: event.availableSeats(occupied),
    };
  }

  private select(matches: (event: Event) => boolean): Event[] {
    return [...this.events.items.values()]
      .filter(matches)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || (a.id < b.id ? -1 : 1));
  }
}
