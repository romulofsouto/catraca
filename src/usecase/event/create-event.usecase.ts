import { AccountId } from "@/src/domain/account/account-id.vo";
import { Event } from "@/src/domain/event/event.entity";
import type { EventRepository } from "@/src/domain/event/event.repository";
import type { CreateEventInput, CreateEventOutput } from "./create-event.dto";
import { parseEventDetails } from "./event-details";

export class CreateEventUseCase {
  constructor(private readonly events: EventRepository) {}

  async execute(input: CreateEventInput): Promise<CreateEventOutput> {
    const event = Event.create(AccountId.from(input.actorId), parseEventDetails(input));
    await this.events.save(event);
    return { eventId: event.id };
  }
}
