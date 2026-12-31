import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventRepository } from "@/src/domain/event/event.repository";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import type { CancelEventInput } from "./cancel-event.dto";
import { lockOwnedEvent } from "./lock-owned-event";

/** Cancela o evento e todos os ingressos dele, juntos. */
export class CancelEventUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly events: EventRepository,
    private readonly tickets: TicketRepository,
  ) {}

  async execute(input: CancelEventInput): Promise<void> {
    await this.unitOfWork.run(async () => {
      const event = await lockOwnedEvent(this.events, input);
      event.cancel();
      await this.events.save(event);
      await this.tickets.cancelByEvent(EventId.from(event.id));
    });
  }
}
