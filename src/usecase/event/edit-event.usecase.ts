import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import type { EventRepository } from "@/src/domain/event/event.repository";
import type { EditEventInput, EditEventOutput } from "./edit-event.dto";
import { parseEventDetails } from "./event-details";
import { lockOwnedEvent } from "./lock-owned-event";

export class EditEventUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly events: EventRepository,
  ) {}

  async execute(input: EditEventInput): Promise<EditEventOutput> {
    return this.unitOfWork.run(async () => {
      // Primeiro o dono, depois os campos: quem não é dono não recebe mensagem de campo.
      const event = await lockOwnedEvent(this.events, input);
      event.edit(parseEventDetails(input));
      await this.events.save(event);
      return {
        name: event.name,
        startsAt: event.startsAt,
        location: event.location,
        capacity: event.capacity,
        priceCents: event.priceCents,
      };
    });
  }
}
