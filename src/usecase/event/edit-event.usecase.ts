import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventRepository } from "@/src/domain/event/event.repository";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import type { EditEventInput, EditEventOutput } from "./edit-event.dto";
import { parseEventDetails } from "./event-details";
import { lockOwnedEvent } from "./lock-owned-event";

export class EditEventUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly events: EventRepository,
    private readonly tickets: TicketRepository,
  ) {}

  async execute(input: EditEventInput): Promise<EditEventOutput> {
    return this.unitOfWork.run(async () => {
      // Primeiro o dono, depois o estado e só então os campos.
      const event = await lockOwnedEvent(this.events, input);
      event.ensureCanChange();
      // Depois do bloqueio e em outra consulta, para contar as compras que acabaram de terminar.
      const occupiedSeats = await this.tickets.countOccupied(EventId.from(event.id));
      event.edit(parseEventDetails(input, occupiedSeats), occupiedSeats);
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
