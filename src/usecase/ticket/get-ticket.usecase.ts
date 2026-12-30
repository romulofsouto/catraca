import { TicketNotFoundError } from "@/src/domain/ticket/errors";
import { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import { toOutput, type GetTicketInput, type GetTicketOutput } from "./get-ticket.dto";

/** Consulta de um ingresso de qualquer canal, sem dados do comprador. */
export class GetTicketUseCase {
  constructor(private readonly tickets: TicketRepository) {}

  async execute(input: GetTicketInput): Promise<GetTicketOutput> {
    const id = TicketId.tryFrom(input.ticketId);
    const ticket = id && (await this.tickets.findById(id));
    if (!ticket) throw new TicketNotFoundError();
    return toOutput(ticket);
  }
}
