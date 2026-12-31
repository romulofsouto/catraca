import { AccountId } from "@/src/domain/account/account-id.vo";
import { availableSeats } from "@/src/domain/event/available-seats";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventQueries } from "@/src/domain/event/event.queries";
import { EventNotFoundError } from "@/src/domain/event/errors";
import type { GetManagedEventInput, GetManagedEventOutput } from "./get-managed-event.dto";

export class GetManagedEventUseCase {
  constructor(private readonly events: EventQueries) {}

  async execute(input: GetManagedEventInput): Promise<GetManagedEventOutput> {
    const id = EventId.tryFrom(input.eventId);
    const event = id && (await this.events.findByOwner(id, AccountId.from(input.actorId)));
    if (!event) throw new EventNotFoundError();
    const { tickets, ...details } = event;
    return {
      ...details,
      dashboard: {
        ...tickets,
        availableSeats: availableSeats(event, tickets.pending + tickets.confirmed),
      },
    };
  }
}
