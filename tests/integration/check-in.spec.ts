import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventCancelledError } from "@/src/domain/event/errors";
import { TicketAlreadyCheckedInError, TicketNotConfirmedError } from "@/src/domain/ticket/errors";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { CancelEventUseCase } from "@/src/usecase/event/cancel-event.usecase";
import { CheckInTicketUseCase } from "@/src/usecase/ticket/check-in-ticket.usecase";
import { SettleTicketUseCase } from "@/src/usecase/ticket/settle-ticket.usecase";
import { newEventDetails } from "../fixtures/events";
import { newTicketProps } from "../fixtures/tickets";
import { createTestDatabase } from "./test-database";

const ROUNDS = Array.from({ length: 10 }, (_, index) => index + 1);
const ACCOUNT = AccountId.generate().value;

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let ticketRepository: TicketDrizzleRepository;
let checkIn: CheckInTicketUseCase;
let cancel: CancelEventUseCase;
let settle: SettleTicketUseCase;

beforeAll(async () => {
  database = await createTestDatabase();
  const { db } = database;
  const unitOfWork = new DrizzleUnitOfWork(db);
  const eventRepository = new EventDrizzleRepository(db);
  ticketRepository = new TicketDrizzleRepository(db);
  checkIn = new CheckInTicketUseCase(unitOfWork, eventRepository, ticketRepository);
  cancel = new CancelEventUseCase(unitOfWork, eventRepository, ticketRepository);
  settle = new SettleTicketUseCase(unitOfWork, eventRepository, ticketRepository);
  await db.insert(accounts).values({
    id: ACCOUNT,
    name: "Conta",
    email: `${ACCOUNT}@exemplo.com`,
    passwordHash: "hash",
    role: "organizer",
  });
});

afterAll(() => database?.drop());

async function newEvent() {
  const id = randomUUID();
  await database.db
    .insert(events)
    .values({ ...newEventDetails(), id, ownerId: ACCOUNT, status: "published" });
  return id;
}

async function newTicket(eventId: string, status = "confirmed", buyer = {}) {
  const props = { ...newTicketProps(eventId), ...buyer, status };
  await ticketRepository.save(Ticket.restore(props));
  return props;
}

const attempt = (eventId: string, code: string) =>
  checkIn.execute({ actorId: ACCOUNT, eventId, code });
const cancelEvent = (eventId: string) => cancel.execute({ actorId: ACCOUNT, eventId });

async function stored(id: string) {
  const [row] = await database.db.select().from(tickets).where(eq(tickets.id, id));
  return row;
}

describe("check-in no PostgreSQL", () => {
  it("check-in grava a hora e nada mais", async () => {
    const eventId = await newEvent();
    const [event] = await database.db.select().from(events).where(eq(events.id, eventId));
    const untouched = await newTicket(eventId);
    const untouchedRow = await stored(untouched.id);
    for (const buyer of [{}, { accountId: ACCOUNT, buyerEmail: null }]) {
      const { id, code } = await newTicket(eventId, "confirmed", buyer);
      const before = await stored(id);
      expect(before.checkedInAt).toBeNull();

      await attempt(eventId, code);

      const after = await stored(id);
      expect(after).toEqual({ ...before, checkedInAt: expect.any(Date) });
      expect(Math.abs(Date.now() - after.checkedInAt!.getTime())).toBeLessThan(10_000);
      await expect(attempt(eventId, code)).rejects.toThrow(TicketAlreadyCheckedInError);
      expect(await stored(id)).toEqual(after);
    }
    expect(await stored(untouched.id)).toEqual(untouchedRow);
    expect(await database.db.select().from(events).where(eq(events.id, eventId))).toEqual([event]);
  });

  it("o banco recusa check-in de ingresso nao confirmado", async () => {
    const eventId = await newEvent();
    for (const status of ["pending", "declined", "cancelled"]) {
      const { id } = await newTicket(eventId, status);
      await expect(
        database.db.update(tickets).set({ checkedInAt: new Date() }).where(eq(tickets.id, id)),
      ).rejects.toMatchObject({ cause: { constraint: "tickets_checked_in_at_check" } });
      expect((await stored(id)).checkedInAt).toBeNull();
    }
  });

  it("cancelar um evento com check-in", async () => {
    const eventId = await newEvent();
    const { id, code } = await newTicket(eventId);
    await attempt(eventId, code);
    const admitted = await stored(id);
    await cancelEvent(eventId);
    expect(await stored(id)).toEqual({ ...admitted, status: "refunded" });
    await expect(attempt(eventId, code)).rejects.toThrow(EventCancelledError);
    expect(await stored(id)).toEqual({ ...admitted, status: "refunded" });
  });

  it("falha ao gravar nao libera a entrada", async () => {
    const { db } = database;
    const eventId = await newEvent();
    const { id, code } = await newTicket(eventId);
    await db.execute(sql`
      create function refuse_ticket_update() returns trigger language plpgsql as $$
      begin
        raise exception 'ingressos bloqueados';
      end $$`);
    await db.execute(sql`
      create trigger refuse_ticket_update before update on tickets
      for each row execute function refuse_ticket_update()`);
    try {
      await expect(attempt(eventId, code)).rejects.toMatchObject({
        cause: { message: "ingressos bloqueados" },
      });
    } finally {
      await db.execute(sql`drop function refuse_ticket_update() cascade`);
    }
    expect((await stored(id)).checkedInAt).toBeNull();
    await attempt(eventId, code);
    expect((await stored(id)).checkedInAt).toBeInstanceOf(Date);
  });
});

describe("operacoes simultaneas ao check-in", () => {
  it.each(ROUNDS)("tentativas simultaneas: so uma entra: rodada %i", async () => {
    const eventId = await newEvent();
    const { id, code } = await newTicket(eventId);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => attempt(eventId, code)),
    );
    const refusals = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : [],
    );
    expect(refusals).toHaveLength(9);
    for (const reason of refusals) expect(reason).toBeInstanceOf(TicketAlreadyCheckedInError);
    expect((await stored(id)).checkedInAt).toBeInstanceOf(Date);
  });

  it.each(ROUNDS)("check-in e cancelamento simultaneos: rodada %i", async (round) => {
    const eventId = await newEvent();
    const all = [];
    for (let index = 0; index < 10; index++) all.push(await newTicket(eventId));
    const operations = all.map(({ code }) => () => attempt(eventId, code));
    const results = await Promise.allSettled(
      operations.toSpliced(round, 0, () => cancelEvent(eventId)).map((start) => start()),
    );
    const [cancellation] = results.splice(round, 1);
    expect(cancellation.status).toBe("fulfilled");
    for (const [index, result] of results.entries()) {
      const row = await stored(all[index].id);
      expect(row.status).toBe("refunded");
      if (result.status === "fulfilled") {
        expect(row.checkedInAt).toBeInstanceOf(Date);
      } else {
        expect(result.reason).toBeInstanceOf(EventCancelledError);
        expect(row.checkedInAt).toBeNull();
      }
    }
  });

  it.each(ROUNDS)("check-in e resposta do gateway simultaneos: rodada %i", async (round) => {
    const eventId = await newEvent();
    const { id, code } = await newTicket(eventId, "pending");
    const operations = [
      () => settle.execute({ ticketId: id, approved: true }),
      () => attempt(eventId, code),
    ];
    if (round % 2) operations.reverse();
    const results = await Promise.allSettled(operations.map((start) => start()));
    if (round % 2) results.reverse();
    const [settlement, admission] = results;
    expect(settlement.status).toBe("fulfilled");
    const row = await stored(id);
    expect(row.status).toBe("confirmed");
    if (admission.status === "fulfilled") {
      expect(row.checkedInAt).toBeInstanceOf(Date);
    } else {
      expect(admission.reason).toBeInstanceOf(TicketNotConfirmedError);
      expect(row.checkedInAt).toBeNull();
    }
  });
});
