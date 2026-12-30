import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventQueries } from "@/src/domain/event/event.queries";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import type { EventOnSale, GetEventOnSaleInput } from "./get-event-on-sale.dto";

export class GetEventOnSaleUseCase {
  constructor(private readonly events: EventQueries) {}

  async execute(input: GetEventOnSaleInput): Promise<EventOnSale> {
    const id = EventId.tryFrom(input.eventId);
    const event = id && (await this.events.findOnSale(id));
    if (!event) throw new EventNotAvailableError();
    return event;
  }
}
