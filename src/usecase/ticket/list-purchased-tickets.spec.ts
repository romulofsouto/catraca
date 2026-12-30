import { beforeEach, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import { Event } from "@/src/domain/event/event.entity";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { PurchasedTicketInMemoryQueries } from "@/src/infra/queries/ticket/purchased-ticket.in-memory-queries";
import { EventInMemoryRepository } from "@/src/infra/repository/event/event.in-memory-repository";
import { TicketInMemoryRepository } from "@/src/infra/repository/ticket/ticket.in-memory-repository";
import { newEventDetails } from "@/tests/fixtures/events";
import { newTicketProps } from "@/tests/fixtures/tickets";
import { ListPurchasedTicketsUseCase } from "./list-purchased-tickets.usecase";

const actorId = AccountId.generate().value;
const details = newEventDetails();

let tickets: TicketInMemoryRepository;
let eventId: string;
let list: ListPurchasedTicketsUseCase;

beforeEach(async () => {
  const events = new EventInMemoryRepository();
  tickets = new TicketInMemoryRepository();
  list = new ListPurchasedTicketsUseCase(new PurchasedTicketInMemoryQueries(tickets, events));
  eventId = EventId.generate().value;
  await events.save(
    Event.restore({
      ...details,
      id: eventId,
      ownerId: AccountId.generate().value,
      status: "published",
      createdAt: new Date(),
    }),
  );
});

async function saveTicket(changes: Partial<ReturnType<typeof newTicketProps>> = {}) {
  const props = { ...newTicketProps(eventId), accountId: actorId, buyerEmail: null, ...changes };
  await tickets.save(Ticket.restore(props));
  return props;
}

describe("listar ingressos comprados", () => {
  it("traz so os ingressos da conta, com o evento", async () => {
    const own = await saveTicket({ status: "declined" });
    await saveTicket({ accountId: AccountId.generate().value });
    await tickets.save(Ticket.restore(newTicketProps(eventId)));
    await expect(list.execute({ actorId })).resolves.toEqual([
      {
        eventName: details.name,
        startsAt: details.startsAt,
        code: own.code,
        status: "declined",
      },
    ]);
  });

  it("lista do mais recente ao mais antigo e, no empate, por ID", async () => {
    const first = await saveTicket({ purchasedAt: new Date("2026-12-30T12:00:00Z") });
    const last = await saveTicket({ purchasedAt: new Date("2026-12-30T14:00:00Z") });
    const same = new Date("2026-12-30T13:00:00Z");
    const tied = [await saveTicket({ purchasedAt: same }), await saveTicket({ purchasedAt: same })];
    tied.sort((a, b) => (a.id < b.id ? 1 : -1));
    const listed = await list.execute({ actorId });
    expect(listed.map(({ code }) => code)).toEqual([last, ...tied, first].map(({ code }) => code));
  });

  it("conta sem ingressos recebe uma lista vazia", async () => {
    await expect(list.execute({ actorId })).resolves.toEqual([]);
  });
});
