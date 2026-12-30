import { AccountId } from "@/src/domain/account/account-id.vo";
import type { EventQueries } from "@/src/domain/event/event.queries";
import type { ListOwnedEventsInput, OwnedEvent } from "./list-owned-events.dto";

export class ListOwnedEventsUseCase {
  constructor(private readonly events: EventQueries) {}

  async execute(input: ListOwnedEventsInput): Promise<OwnedEvent[]> {
    return this.events.listByOwner(AccountId.from(input.actorId));
  }
}
