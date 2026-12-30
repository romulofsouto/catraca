import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventRepository } from "@/src/domain/event/event.repository";
import { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import type { SettleTicketInput } from "./settle-ticket.dto";

/** Aplica a resposta do gateway. Resposta repetida, atrasada ou sem ingresso não muda nada. */
export class SettleTicketUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly events: EventRepository,
    private readonly tickets: TicketRepository,
  ) {}

  async execute(input: SettleTicketInput): Promise<void> {
    const id = TicketId.tryFrom(input.ticketId);
    if (!id) return;

    await this.unitOfWork.run(async () => {
      const found = await this.tickets.findById(id);
      if (!found) return;

      // A primeira leitura só revela o evento. O ingresso que vale é o lido depois do bloqueio.
      await this.events.findByIdForUpdate(EventId.from(found.eventId));
      const ticket = await this.tickets.findById(id);
      if (ticket?.settle(input.approved)) await this.tickets.save(ticket);
    });
  }
}
