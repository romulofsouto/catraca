import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventRepository } from "@/src/domain/event/event.repository";
import { TicketNotFoundError } from "@/src/domain/ticket/errors";
import { TicketCode } from "@/src/domain/ticket/ticket-code.vo";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import { lockOwnedEvent } from "@/src/usecase/event/lock-owned-event";
import type { CheckInTicketInput } from "./check-in-ticket.dto";

/**
 * Libera a entrada de uma pessoa. A ordem das verificações é a da regra R10: a
 * primeira situação verdadeira define o erro. Terminar sem erro é a entrada liberada.
 */
export class CheckInTicketUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly events: EventRepository,
    private readonly tickets: TicketRepository,
  ) {}

  async execute(input: CheckInTicketInput): Promise<void> {
    await this.unitOfWork.run(async () => {
      const event = await lockOwnedEvent(this.events, input);
      const code = TicketCode.fromTyped(input.code);
      const ticket = code && (await this.tickets.findByCode(EventId.from(event.id), code));
      if (!ticket) throw new TicketNotFoundError();
      event.ensureAdmitsPeople();
      ticket.checkIn();
      await this.tickets.save(ticket);
    });
  }
}
