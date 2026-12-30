import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventQueries } from "@/src/domain/event/event.queries";
import { EventNotFoundError } from "@/src/domain/event/errors";
import type { GetManagedEventInput, ManagedEvent } from "./get-managed-event.dto";

export class GetManagedEventUseCase {
  constructor(private readonly events: EventQueries) {}

  async execute(input: GetManagedEventInput): Promise<ManagedEvent> {
    const id = EventId.tryFrom(input.eventId);
    const event = id && (await this.events.findByOwner(id, AccountId.from(input.actorId)));
    if (!event) throw new EventNotFoundError();
    return event;
  }
}
