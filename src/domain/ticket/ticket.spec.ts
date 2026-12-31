import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { Email } from "@/src/domain/account/email.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import { Event } from "@/src/domain/event/event.entity";
import { newEventDetails } from "@/tests/fixtures/events";
import { newTicketProps } from "@/tests/fixtures/tickets";
import { CardNumber } from "./card-number.vo";
import {
  InvalidCardNumberError,
  InvalidTicketBuyerError,
  InvalidTicketStatusError,
} from "./errors";
import { TicketBuyer } from "./ticket-buyer.vo";
import { TicketCode } from "./ticket-code.vo";
import { TicketId } from "./ticket-id.vo";
import { STATUS_AFTER_EVENT_CANCELLATION, TicketStatus } from "./ticket-status.vo";
import { Ticket } from "./ticket.entity";

const NUMBER = "4000123456780001";

describe("CardNumber", () => {
  it("cartao aceita 16 digitos e recusa o resto", () => {
    expect(CardNumber.create(NUMBER).lastFour).toBe("0001");
    for (const refused of [
      "400000000000001",
      "40000000000000001",
      "400000000000000a",
      "4000 0000 0000 0001",
      "400000000000 001",
      `${NUMBER}\n`,
      "",
      "٤".repeat(16),
      "４".repeat(16),
    ]) {
      expect(() => CardNumber.create(refused)).toThrow(InvalidCardNumberError);
    }
  });

  it("cartao nao aparece em texto nem em JSON", () => {
    const card = CardNumber.create(NUMBER);
    for (const text of [`${card}`, JSON.stringify({ card }), inspect(card, { showHidden: true })]) {
      expect(text).not.toContain(NUMBER);
      expect(text).not.toContain("0001");
    }
    try {
      CardNumber.create("1234567");
      expect.unreachable();
    } catch (error) {
      expect(inspect(error)).not.toContain("1234567");
    }
  });
});

describe("TicketCode", () => {
  it("codigo tem 8 letras maiusculas ou digitos", () => {
    const codes = Array.from({ length: 1_000 }, () => TicketCode.generate().value);
    for (const code of codes) expect(code).toMatch(/^[A-Z0-9]{8}$/);
    expect(new Set(codes).size).toBe(1_000);
  });
});

describe("TicketBuyer", () => {
  it("e uma conta na vitrine ou um e-mail no parceiro", () => {
    const accountId = AccountId.generate();
    expect(TicketBuyer.showcase(accountId)).toMatchObject({
      channel: "showcase",
      accountId: accountId.value,
      email: null,
    });
    expect(TicketBuyer.partner(Email.create("Ana@Exemplo.com"))).toMatchObject({
      channel: "partner",
      accountId: null,
      email: "ana@exemplo.com",
    });
  });

  it("nao restaura um comprador ausente nem duplo", () => {
    const accountId = AccountId.generate().value;
    for (const props of [
      { accountId: null, buyerEmail: null },
      { accountId, buyerEmail: "ana@exemplo.com" },
    ]) {
      expect(() => TicketBuyer.restore(props)).toThrow(InvalidTicketBuyerError);
    }
  });
});

describe("Ticket", () => {
  it("nasce pendente, com o preco do evento", () => {
    const event = Event.restore({
      ...newEventDetails(),
      id: EventId.generate().value,
      ownerId: AccountId.generate().value,
      status: "published",
      createdAt: new Date(),
    });
    const ticket = Ticket.purchase(event, TicketBuyer.partner(Email.create("ana@exemplo.com")));
    expect(ticket).toMatchObject({
      eventId: event.id,
      channel: "partner",
      buyerEmail: "ana@exemplo.com",
      status: "pending",
      pricePaidCents: event.priceCents,
      occupiesSeat: true,
    });
    expect(() => JSON.stringify(ticket)).toThrow();
  });

  it("resposta do gateway confirma ou recusa um pendente", () => {
    const props = newTicketProps(EventId.generate().value);
    const approved = Ticket.restore(props);
    expect(approved.settle(true)).toBe(true);
    expect(approved).toMatchObject({ status: "confirmed", occupiesSeat: true });
    const declined = Ticket.restore(props);
    expect(declined.settle(false)).toBe(true);
    expect(declined).toMatchObject({ status: "declined", occupiesSeat: false });
  });

  it.each(["confirmed", "declined", "cancelled", "refunded"])(
    "so ingresso pendente e liquidado: %s",
    (status) => {
      for (const approved of [true, false]) {
        const ticket = Ticket.restore({ ...newTicketProps(EventId.generate().value), status });
        expect(ticket.settle(approved)).toBe(false);
        expect(ticket.status).toBe(status);
      }
    },
  );

  it("cancelamento muda so pendente e confirmado", () => {
    expect(STATUS_AFTER_EVENT_CANCELLATION).toEqual({
      pending: "cancelled",
      confirmed: "refunded",
    });
  });

  it("estado desconhecido e recusado, e identificador mal formado vale como inexistente", () => {
    expect(() => TicketStatus.create("deleted")).toThrow(InvalidTicketStatusError);
    expect(TicketId.tryFrom("abc")).toBeNull();
  });
});
