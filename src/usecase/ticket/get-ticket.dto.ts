import type { TicketStatusName } from "@/src/domain/ticket/ticket-status.vo";
import type { Ticket } from "@/src/domain/ticket/ticket.entity";

export type GetTicketInput = { ticketId: string };

export type GetTicketOutput = {
  ticketId: string;
  code: string;
  eventId: string;
  status: TicketStatusName;
  checkedIn: boolean;
};

export function toOutput(ticket: Ticket): GetTicketOutput {
  return {
    ticketId: ticket.id,
    code: ticket.code,
    eventId: ticket.eventId,
    status: ticket.status,
    // O check-in chega com a F07. Até lá, nenhum ingresso passou por ele.
    checkedIn: false,
  };
}
