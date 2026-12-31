import { beforeEach, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventCancelledError, EventNotFoundError } from "@/src/domain/event/errors";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventStatusName } from "@/src/domain/event/event-status.vo";
import { Event } from "@/src/domain/event/event.entity";
import {
  EmptyTicketCodeError,
  TicketAlreadyCheckedInError,
  TicketNotConfirmedError,
  TicketNotFoundError,
} from "@/src/domain/ticket/errors";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { InMemoryUnitOfWork } from "@/src/infra/persistence/in-memory-unit-of-work";
import { EventInMemoryRepository } from "@/src/infra/repository/event/event.in-memory-repository";
import { TicketInMemoryRepository } from "@/src/infra/repository/ticket/ticket.in-memory-repository";
import { newEventDetails } from "@/tests/fixtures/events";
import { newTicketProps } from "@/tests/fixtures/tickets";
import { CheckInTicketUseCase } from "./check-in-ticket.usecase";

const A = AccountId.generate().value;
const B = AccountId.generate().value;
const NEVER_ISSUED = "ZZZZZZZZ";
const USED_AT = new Date("2026-12-30T23:00:00Z");

let events: EventInMemoryRepository;
let tickets: TicketInMemoryRepository;
let checkIn: CheckInTicketUseCase;

beforeEach(() => {
  events = new EventInMemoryRepository();
  tickets = new TicketInMemoryRepository();
  checkIn = new CheckInTicketUseCase(new InMemoryUnitOfWork(), events, tickets);
});

async function saveEvent(
  changes: { ownerId?: string; status?: EventStatusName; startsAt?: Date } = {},
) {
  const id = EventId.generate().value;
  await events.save(
    Event.restore({
      ...newEventDetails(),
      id,
      ownerId: A,
      status: "published",
      createdAt: new Date(),
      ...changes,
    }),
  );
  return id;
}

async function saveTicket(eventId: string, status = "confirmed", checkedInAt: Date | null = null) {
  const props = { ...newTicketProps(eventId), status, checkedInAt };
  await tickets.save(Ticket.restore(props));
  return props;
}

const attempt = (eventId: string, code: string, actorId = A) =>
  checkIn.execute({ actorId, eventId, code });

const timeOf = (id: string) => tickets.items.get(id)!.checkedInAt;

describe("check-in", () => {
  it("libera a entrada uma vez, sem mudar o estado do ingresso", async () => {
    const eventId = await saveEvent();
    const { id, code } = await saveTicket(eventId);
    await attempt(eventId, ` ${code.toLowerCase()} `);
    const time = timeOf(id);
    expect(time).toBeInstanceOf(Date);
    expect(tickets.items.get(id)?.status).toBe("confirmed");

    await expect(attempt(eventId, code)).rejects.toThrow(TicketAlreadyCheckedInError);
    expect(timeOf(id)).toBe(time);
  });

  it("a data do evento nao limita o check-in", async () => {
    for (const startsAt of [new Date("2020-01-01T00:00:00Z"), new Date("2090-01-01T00:00:00Z")]) {
      const eventId = await saveEvent({ startsAt });
      const { code } = await saveTicket(eventId);
      await expect(attempt(eventId, code)).resolves.toBeUndefined();
    }
  });

  it.each(["pending", "declined", "cancelled", "refunded"])(
    "ingresso nao confirmado e recusado: %s",
    async (status) => {
      const eventId = await saveEvent();
      const { id, code } = await saveTicket(eventId, status);
      await expect(attempt(eventId, code)).rejects.toThrow(TicketNotConfirmedError);
      expect(timeOf(id)).toBeNull();
    },
  );

  it("a primeira situacao verdadeira define a resposta", async () => {
    const cancelled = await saveEvent({ status: "cancelled" });
    const { code: foreign } = await saveTicket(await saveEvent());
    for (const code of [foreign, NEVER_ISSUED, "ABC"]) {
      await expect(attempt(cancelled, code)).rejects.toThrow(TicketNotFoundError);
    }
    await expect(attempt(cancelled, " ")).rejects.toThrow(EmptyTicketCodeError);

    for (const [status, time] of [
      ["pending", null],
      ["cancelled", null],
      ["declined", null],
      ["refunded", null],
      ["refunded", USED_AT],
      ["confirmed", USED_AT],
    ] as const) {
      const { id, code } = await saveTicket(cancelled, status, time);
      await expect(attempt(cancelled, code)).rejects.toThrow(EventCancelledError);
      expect(timeOf(id)).toBe(time);
    }

    const published = await saveEvent();
    const { code } = await saveTicket(published, "refunded", USED_AT);
    await expect(attempt(published, code)).rejects.toThrow(TicketNotConfirmedError);
  });

  it("codigo de outro evento nao se distingue de codigo inexistente", async () => {
    const [eventId, draft] = [await saveEvent(), await saveEvent({ status: "draft" })];
    const own = await saveTicket(await saveEvent());
    const foreign = await saveTicket(await saveEvent({ ownerId: B }));
    for (const target of [eventId, draft]) {
      for (const code of [own.code, foreign.code, NEVER_ISSUED, "ABC", "ABCDEFGHJ", "AB-DEF12"]) {
        await expect(attempt(target, code)).rejects.toStrictEqual(new TicketNotFoundError());
      }
    }
    for (const { id } of [own, foreign]) expect(timeOf(id)).toBeNull();
  });

  it("so o dono faz check-in, e isso vem antes do codigo", async () => {
    const eventId = await saveEvent();
    const { id, code } = await saveTicket(eventId);
    for (const typed of ["", code]) {
      await expect(attempt(eventId, typed, B)).rejects.toThrow(EventNotFoundError);
      for (const unknown of [EventId.generate().value, "abc"]) {
        await expect(attempt(unknown, typed)).rejects.toThrow(EventNotFoundError);
      }
    }
    expect(timeOf(id)).toBeNull();
  });
});
