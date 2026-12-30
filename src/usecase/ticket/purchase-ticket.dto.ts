import type { Ticket } from "@/src/domain/ticket/ticket.entity";

export type PurchaseTicketInput = {
  eventId: string;
  cardNumber: string;
  buyer: { channel: "showcase"; accountId: string } | { channel: "partner"; email: string };
};

export type PurchaseTicketOutput = { ticketId: string; code: string; status: "pending" };

export function toOutput(ticket: Ticket): PurchaseTicketOutput {
  // A compra responde antes do gateway: o ingresso acabou de nascer pendente.
  return { ticketId: ticket.id, code: ticket.code, status: "pending" };
}
