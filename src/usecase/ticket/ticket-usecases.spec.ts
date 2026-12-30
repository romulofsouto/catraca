import { beforeEach, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { InvalidEmailError } from "@/src/domain/account/errors";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventStatusName } from "@/src/domain/event/event-status.vo";
import { Event } from "@/src/domain/event/event.entity";
import { InvalidCardNumberError, SoldOutError } from "@/src/domain/ticket/errors";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { InMemoryUnitOfWork } from "@/src/infra/persistence/in-memory-unit-of-work";
import { EventInMemoryRepository } from "@/src/infra/repository/event/event.in-memory-repository";
import { TicketInMemoryRepository } from "@/src/infra/repository/ticket/ticket.in-memory-repository";
import { newEventDetails } from "@/tests/fixtures/events";
import { CARDS, newTicketProps, partnerBuyer, showcaseBuyer } from "@/tests/fixtures/tickets";
import { PurchaseTicketUseCase } from "./purchase-ticket.usecase";
import { SettleTicketUseCase } from "./settle-ticket.usecase";

const buyer = showcaseBuyer(AccountId.generate().value);
const cardNumber = CARDS.approvedFast;

let events: EventInMemoryRepository;
let tickets: TicketInMemoryRepository;
let charges: { ticketId: string; lastFour: string }[];
let purchase: PurchaseTicketUseCase;

beforeEach(() => {
  events = new EventInMemoryRepository();
  tickets = new TicketInMemoryRepository();
  charges = [];
  purchase = new PurchaseTicketUseCase(new InMemoryUnitOfWork(), events, tickets, {
    requestCharge: async (ticket, card) => {
      charges.push({ ticketId: ticket.id, lastFour: card.lastFour });
    },
  });
});

async function saveEvent(
  changes: { capacity?: number; status?: EventStatusName; startsAt?: Date; priceCents?: number } = {},
  id = EventId.generate().value,
) {
  await events.save(
    Event.restore({
      ...newEventDetails(),
      id,
      ownerId: AccountId.generate().value,
      status: "published",
      createdAt: new Date(),
      ...changes,
    }),
  );
  return id;
}

describe("comprar", () => {
  it("cria um ingresso pendente e pede a cobranca, nos dois canais", async () => {
    const eventId = await saveEvent();
    for (const who of [buyer, partnerBuyer("ana@exemplo.com")]) {
      const output = await purchase.execute({ eventId, cardNumber, buyer: who });
      expect(output).toEqual({
        ticketId: expect.any(String),
        code: expect.stringMatching(/^[A-Z0-9]{8}$/),
        status: "pending",
      });
      expect(tickets.items.get(output.ticketId)).toMatchObject({
        eventId,
        code: output.code,
        channel: who.channel,
        accountId: who.channel === "showcase" ? who.accountId : null,
        buyerEmail: who.channel === "partner" ? who.email : null,
        status: "pending",
      });
      expect(charges.at(-1)).toEqual({ ticketId: output.ticketId, lastFour: "0001" });
    }
  });

  it("compra confere cartao, evento e vaga nesta ordem", async () => {
    const full = await saveEvent({ capacity: 1 });
    await tickets.save(Ticket.restore({ ...newTicketProps(full), status: "confirmed" }));
    const draft = await saveEvent({ status: "draft" });
    const cancelled = await saveEvent({ status: "cancelled" });
    const never = EventId.generate().value;

    for (const eventId of [full, draft, cancelled, never, "abc"]) {
      await expect(
        purchase.execute({ eventId, cardNumber: "4000 0000 0000 0001", buyer }),
      ).rejects.toThrow(InvalidCardNumberError);
    }
    for (const eventId of [draft, cancelled, never, "abc"]) {
      await expect(purchase.execute({ eventId, cardNumber, buyer })).rejects.toThrow(
        EventNotAvailableError,
      );
    }
    await expect(purchase.execute({ eventId: full, cardNumber, buyer })).rejects.toThrow(
      SoldOutError,
    );
    await expect(
      purchase.execute({ eventId: "abc", cardNumber, buyer: partnerBuyer("sem-arroba") }),
    ).rejects.toThrow(InvalidEmailError);

    expect(tickets.items.size).toBe(1);
    expect(charges).toEqual([]);
  });

  it("compra guarda o preco do momento", async () => {
    const eventId = await saveEvent({ priceCents: 10_000 });
    const first = await purchase.execute({ eventId, cardNumber, buyer });
    await saveEvent({ priceCents: 15_000 }, eventId);
    const second = await purchase.execute({ eventId, cardNumber, buyer });
    expect(tickets.items.get(first.ticketId)?.pricePaidCents).toBe(10_000);
    expect(tickets.items.get(second.ticketId)?.pricePaidCents).toBe(15_000);
  });

  it("so pendentes e confirmados ocupam vaga", async () => {
    const eventId = await saveEvent({ capacity: 3 });
    for (const status of ["pending", "confirmed", "declined", "cancelled", "refunded"]) {
      await tickets.save(Ticket.restore({ ...newTicketProps(eventId), status }));
    }
    await purchase.execute({ eventId, cardNumber, buyer });
    await expect(purchase.execute({ eventId, cardNumber, buyer })).rejects.toThrow(SoldOutError);
  });

  it("evento que ja comecou continua a venda", async () => {
    const eventId = await saveEvent({ startsAt: new Date("2020-01-01T00:00:00Z") });
    await expect(purchase.execute({ eventId, cardNumber, buyer })).resolves.toMatchObject({
      status: "pending",
    });
  });
});

describe("liquidar", () => {
  let settle: SettleTicketUseCase;

  beforeEach(() => {
    settle = new SettleTicketUseCase(new InMemoryUnitOfWork(), events, tickets);
  });

  it("confirma ou recusa um pendente, e a recusa libera a vaga", async () => {
    const eventId = await saveEvent({ capacity: 1 });
    const declined = await purchase.execute({ eventId, cardNumber, buyer });
    await settle.execute({ ticketId: declined.ticketId, approved: false });
    expect(tickets.items.get(declined.ticketId)?.status).toBe("declined");

    const approved = await purchase.execute({ eventId, cardNumber, buyer });
    await settle.execute({ ticketId: approved.ticketId, approved: true });
    expect(tickets.items.get(approved.ticketId)?.status).toBe("confirmed");
  });

  it("ignora resposta repetida, atrasada ou sem ingresso", async () => {
    const eventId = await saveEvent();
    for (const status of ["confirmed", "declined", "cancelled", "refunded"]) {
      const ticket = Ticket.restore({ ...newTicketProps(eventId), status });
      await tickets.save(ticket);
      for (const approved of [true, false]) await settle.execute({ ticketId: ticket.id, approved });
      expect(ticket.status).toBe(status);
    }
    for (const ticketId of [EventId.generate().value, "abc"]) {
      await expect(settle.execute({ ticketId, approved: true })).resolves.toBeUndefined();
    }
  });
});
