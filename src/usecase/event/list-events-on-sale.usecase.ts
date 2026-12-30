import type { EventQueries } from "@/src/domain/event/event.queries";
import type { EventOnSale } from "./list-events-on-sale.dto";

export class ListEventsOnSaleUseCase {
  constructor(private readonly events: EventQueries) {}

  async execute(): Promise<EventOnSale[]> {
    return this.events.listOnSale();
  }
}
