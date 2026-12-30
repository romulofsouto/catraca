import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import {
  EventAlreadyCancelledError,
  EventCancelledError,
  EventNotAvailableError,
} from "@/src/domain/event/errors";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { SimulatedPaymentAnswers } from "@/src/infra/gateway/simulated-payment-answers";
import { SimulatedPaymentGateway } from "@/src/infra/gateway/simulated-payment.gateway";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { simulatedCharges } from "@/src/infra/persistence/schema/simulated-charges";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { CancelEventUseCase } from "@/src/usecase/event/cancel-event.usecase";
import { EditEventUseCase } from "@/src/usecase/event/edit-event.usecase";
import { PurchaseTicketUseCase } from "@/src/usecase/ticket/purchase-ticket.usecase";
import { SettleTicketUseCase } from "@/src/usecase/ticket/settle-ticket.usecase";
import { newEventDetails } from "../fixtures/events";
import { CARDS, newTicketProps, partnerBuyer, showcaseBuyer } from "../fixtures/tickets";
import { createTestDatabase } from "./test-database";

const ROUNDS = Array.from({ length: 10 }, (_, index) => index + 1);
const STATUSES = ["pending", "confirmed", "declined", "cancelled", "refunded"];
const ACCOUNT = AccountId.generate().value;

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let ticketRepository: TicketDrizzleRepository;
let purchase: PurchaseTicketUseCase;
let cancel: CancelEventUseCase;
let edit: EditEventUseCase;
let settle: SettleTicketUseCase;

beforeAll(async () => {
  database = await createTestDatabase();
  const { db } = database;
  const unitOfWork = new DrizzleUnitOfWork(db);
  const eventRepository = new EventDrizzleRepository(db);
  ticketRepository = new TicketDrizzleRepository(db);
  purchase = new PurchaseTicketUseCase(
    unitOfWork,
    eventRepository,
    ticketRepository,
    new SimulatedPaymentGateway(db, { fastMs: 0, slowMs: 0 }),
  );
  cancel = new CancelEventUseCase(unitOfWork, eventRepository, ticketRepository);
  edit = new EditEventUseCase(unitOfWork, eventRepository, ticketRepository);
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

async function newEvent(capacity = 100) {
  const details = { ...newEventDetails(), capacity };
  const id = randomUUID();
  await database.db
    .insert(events)
    .values({ ...details, id, ownerId: ACCOUNT, status: "published" });
  return { id, details };
}

const cancelEvent = (eventId: string) => cancel.execute({ actorId: ACCOUNT, eventId });

/** Compra pelos dois canais, alternados. */
function buy(eventId: string, index: number, cardNumber = CARDS.approvedFast) {
  return purchase.execute({
    eventId,
    cardNumber,
    buyer: index % 2 ? partnerBuyer() : showcaseBuyer(ACCOUNT),
  });
}

async function eventRow(id: string) {
  const [row] = await database.db.select().from(events).where(eq(events.id, id));
  return row;
}

const ticketRows = (eventId: string) =>
  database.db.select().from(tickets).where(eq(tickets.eventId, eventId)).orderBy(tickets.id);

const statusesOf = async (eventId: string) =>
  new Set((await ticketRows(eventId)).map(({ status }) => status));

/** Um ingresso de cada estado, em cada canal. */
async function addTicketsInAllStatuses(eventId: string) {
  for (const buyer of [{}, { accountId: ACCOUNT, buyerEmail: null }]) {
    for (const status of STATUSES) {
      await ticketRepository.save(
        Ticket.restore({ ...newTicketProps(eventId), ...buyer, status }),
      );
    }
  }
}

describe("cancelamento no PostgreSQL", () => {
  it("cancelar muda evento e ingressos juntos", async () => {
    const [target, other] = [await newEvent(), await newEvent()];
    for (const { id } of [target, other]) await addTicketsInAllStatuses(id);
    const [event, before] = [await eventRow(target.id), await ticketRows(target.id)];
    const [otherEvent, otherBefore] = [await eventRow(other.id), await ticketRows(other.id)];

    await cancelEvent(target.id);

    expect(await eventRow(target.id)).toEqual({ ...event, status: "cancelled" });
    const final: Record<string, string> = { pending: "cancelled", confirmed: "refunded" };
    expect(await ticketRows(target.id)).toEqual(
      before.map((row) => ({ ...row, status: final[row.status] ?? row.status })),
    );
    expect(await eventRow(other.id)).toEqual(otherEvent);
    expect(await ticketRows(other.id)).toEqual(otherBefore);
  });

  it("falha nos ingressos desfaz o cancelamento do evento", async () => {
    const { db } = database;
    const { id } = await newEvent();
    await addTicketsInAllStatuses(id);
    const [event, before] = [await eventRow(id), await ticketRows(id)];
    await db.execute(sql`
      create function refuse_ticket_update() returns trigger language plpgsql as $$
      begin
        raise exception 'ingressos bloqueados';
      end $$`);
    await db.execute(sql`
      create trigger refuse_ticket_update before update on tickets
      for each row execute function refuse_ticket_update()`);
    try {
      await expect(cancelEvent(id)).rejects.toMatchObject({
        cause: { message: "ingressos bloqueados" },
      });
    } finally {
      await db.execute(sql`drop trigger refuse_ticket_update on tickets`);
    }
    expect(await eventRow(id)).toEqual(event);
    expect(await ticketRows(id)).toEqual(before);

    await cancelEvent(id);
    expect((await eventRow(id)).status).toBe("cancelled");
  });

  it("resposta atrasada nao muda ingresso cancelado nem estornado", async () => {
    const { db } = database;
    const { id } = await newEvent();
    const confirmed = await buy(id, 0);
    await settle.execute({ ticketId: confirmed.ticketId, approved: true });
    await buy(id, 1);
    await buy(id, 2, CARDS.declinedFast);
    await cancelEvent(id);
    const after = await ticketRows(id);
    expect(after.map(({ status }) => status).sort()).toEqual([
      "cancelled",
      "cancelled",
      "refunded",
    ]);

    // Uma entrega pela rotina e outra repetida, com as duas respostas possíveis.
    await new SimulatedPaymentAnswers(db, (answer) => settle.execute(answer)).deliverDue();
    for (const { id: ticketId } of after) {
      for (const approved of [true, false]) await settle.execute({ ticketId, approved });
      const [charge] = await db
        .select()
        .from(simulatedCharges)
        .where(eq(simulatedCharges.ticketId, ticketId));
      expect(charge.answeredAt).toBeInstanceOf(Date);
    }
    expect(await ticketRows(id)).toEqual(after);
  });

  it("cancela um evento com 100.000 ingressos em ate 10 segundos", async () => {
    const { db } = database;
    const { id } = await newEvent(100_000);
    // Código único em base 16: 8 caracteres, com um prefixo que os outros testes não usam.
    await db.execute(sql`
      insert into tickets
        (id, event_id, code, channel, buyer_email, status, price_paid_cents, purchased_at)
      select gen_random_uuid(), ${id}, 'ZZZ' || upper(lpad(to_hex(n), 5, '0')), 'partner',
        'ana@exemplo.com', case when n % 2 = 0 then 'pending' else 'confirmed' end, 10000, now()
      from generate_series(1, 100000) as n`);

    const start = performance.now();
    await cancelEvent(id);
    expect(performance.now() - start).toBeLessThan(10_000);

    const { rows } = await db.execute(sql`
      select status, count(*)::int as total from tickets
      where event_id = ${id} group by status order by status`);
    expect(rows).toEqual([
      { status: "cancelled", total: 50_000 },
      { status: "refunded", total: 50_000 },
    ]);
  });
});

describe("operacoes simultaneas ao cancelamento", () => {
  /** Começa todas juntas, com o cancelamento em uma posição diferente a cada rodada. */
  async function runWithCancellation(
    eventId: string,
    round: number,
    operations: (() => Promise<unknown>)[],
  ) {
    const position = (round - 1) * 2;
    const all = operations.toSpliced(position, 0, () => cancelEvent(eventId));
    const results = await Promise.allSettled(all.map((start) => start()));
    const [cancellation] = results.splice(position, 1);
    expect(cancellation.status).toBe("fulfilled");
    expect((await eventRow(eventId)).status).toBe("cancelled");
    return results;
  }

  it.each(ROUNDS)("compras simultaneas nao deixam ingresso vivo: rodada %i", async (round) => {
    const { id } = await newEvent();
    const results = await runWithCancellation(
      id,
      round,
      Array.from({ length: 20 }, (_, index) => () => buy(id, index)),
    );
    for (const result of results) {
      if (result.status === "rejected") {
        expect(result.reason).toBeInstanceOf(EventNotAvailableError);
      }
    }
    const rows = await ticketRows(id);
    expect(rows).toHaveLength(results.filter(({ status }) => status === "fulfilled").length);
    for (const { status } of rows) expect(status).toBe("cancelled");
  });

  it.each(ROUNDS)("respostas simultaneas nao deixam ingresso vivo: rodada %i", async (round) => {
    const { id } = await newEvent();
    const bought = [];
    for (let index = 0; index < 20; index++) bought.push(await buy(id, index));
    const results = await runWithCancellation(
      id,
      round,
      bought.map(
        ({ ticketId }, index) =>
          () =>
            settle.execute({ ticketId, approved: index % 3 !== 0 }),
      ),
    );
    for (const { status } of results) expect(status).toBe("fulfilled");
    const statuses = await statusesOf(id);
    for (const alive of ["pending", "confirmed"] as const) expect(statuses).not.toContain(alive);
  });

  it.each(ROUNDS)("edicao simultanea nao reabre o evento: rodada %i", async (round) => {
    const { id, details } = await newEvent();
    const { name } = newEventDetails();
    const operations = [
      () => edit.execute({ actorId: ACCOUNT, eventId: id, ...details, name }),
      () => cancelEvent(id),
    ];
    if (round % 2) operations.reverse();
    const results = await Promise.allSettled(operations.map((start) => start()));
    if (round % 2) results.reverse();
    const [editing, cancellation] = results;
    expect(cancellation.status).toBe("fulfilled");
    if (editing.status === "rejected") expect(editing.reason).toBeInstanceOf(EventCancelledError);
    expect(await eventRow(id)).toMatchObject({
      status: "cancelled",
      name: editing.status === "fulfilled" ? name : details.name,
    });
  });

  it("cancelamentos simultaneos: so um acontece", async () => {
    const { id } = await newEvent();
    await addTicketsInAllStatuses(id);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => cancelEvent(id)));
    const refusals = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : [],
    );
    expect(refusals).toHaveLength(9);
    for (const reason of refusals) expect(reason).toBeInstanceOf(EventAlreadyCancelledError);
    expect(await statusesOf(id)).toEqual(new Set(["cancelled", "declined", "refunded"]));
  });
});
