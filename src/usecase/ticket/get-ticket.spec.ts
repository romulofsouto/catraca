import { beforeEach, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import { TicketNotFoundError } from "@/src/domain/ticket/errors";
import { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { TicketInMemoryRepository } from "@/src/infra/repository/ticket/ticket.in-memory-repository";
import { newTicketProps } from "@/tests/fixtures/tickets";
import { GetTicketUseCase } from "./get-ticket.usecase";

let tickets: TicketInMemoryRepository;
let getTicket: GetTicketUseCase;

beforeEach(() => {
  tickets = new TicketInMemoryRepository();
  getTicket = new GetTicketUseCase(tickets);
});

describe("consultar ingresso", () => {
  it("consulta encontra ingresso dos dois canais, sem check-in", async () => {
    const partner = newTicketProps(EventId.generate().value);
    const showcase = {
      ...newTicketProps(EventId.generate().value),
      accountId: AccountId.generate().value,
      buyerEmail: null,
    };
    for (const props of [partner, showcase]) {
      for (const status of ["pending", "confirmed", "declined", "cancelled", "refunded"]) {
        await tickets.save(Ticket.restore({ ...props, status }));
        expect(await getTicket.execute({ ticketId: props.id })).toStrictEqual({
          ticketId: props.id,
          code: props.code,
          eventId: props.eventId,
          status,
          checkedIn: false,
        });
      }
    }
  });

  it("ingresso que nunca existiu", async () => {
    await expect(getTicket.execute({ ticketId: TicketId.generate().value })).rejects.toThrow(
      TicketNotFoundError,
    );
  });

  it("identificador mal formado vale como ingresso inexistente", async () => {
    await expect(getTicket.execute({ ticketId: "abc" })).rejects.toThrow(TicketNotFoundError);
  });
});
