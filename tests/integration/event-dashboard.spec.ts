import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventNotFoundError } from "@/src/domain/event/errors";
import type { EventStatusName } from "@/src/domain/event/event-status.vo";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { SimulatedPaymentGateway } from "@/src/infra/gateway/simulated-payment.gateway";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { EventDrizzleQueries } from "@/src/infra/queries/event/event.drizzle-queries";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { CancelEventUseCase } from "@/src/usecase/event/cancel-event.usecase";
import type { GetManagedEventOutput } from "@/src/usecase/event/get-managed-event.dto";
import { GetManagedEventUseCase } from "@/src/usecase/event/get-managed-event.usecase";
import { PurchaseTicketUseCase } from "@/src/usecase/ticket/purchase-ticket.usecase";
import { SettleTicketUseCase } from "@/src/usecase/ticket/settle-ticket.usecase";
import { newEventDetails } from "../fixtures/events";
import { CARDS, newTicketProps, partnerBuyer, showcaseBuyer } from "../fixtures/tickets";
import { createTestDatabase } from "./test-database";

const ROUNDS = Array.from({ length: 10 }, (_, index) => index + 1);
const [A, B] = [AccountId.generate().value, AccountId.generate().value];
const ZEROS = {
  confirmed: 0,
  pending: 0,
  checkedIn: 0,
  availableSeats: 0,
  revenueCents: 0,
  refunded: 0,
};

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let ticketRepository: TicketDrizzleRepository;
let getManaged: GetManagedEventUseCase;
let purchase: PurchaseTicketUseCase;
let settle: SettleTicketUseCase;
let cancel: CancelEventUseCase;

beforeAll(async () => {
  database = await createTestDatabase();
  const { db } = database;
  const unitOfWork = new DrizzleUnitOfWork(db);
  const eventRepository = new EventDrizzleRepository(db);
  ticketRepository = new TicketDrizzleRepository(db);
  getManaged = new GetManagedEventUseCase(new EventDrizzleQueries(db));
  purchase = new PurchaseTicketUseCase(
    unitOfWork,
    eventRepository,
    ticketRepository,
    new SimulatedPaymentGateway(db, { fastMs: 0, slowMs: 0 }),
  );
  settle = new SettleTicketUseCase(unitOfWork, eventRepository, ticketRepository);
  cancel = new CancelEventUseCase(unitOfWork, eventRepository, ticketRepository);
  await db.insert(accounts).values(
    [A, B].map((id) => ({
      id,
      name: "Conta",
      email: `${id}@exemplo.com`,
      passwordHash: "hash",
      role: "organizer" as const,
    })),
  );
});

afterAll(() => database?.drop());

async function newEvent(changes: { capacity?: number; status?: EventStatusName } = {}) {
  const id = randomUUID();
  await database.db
    .insert(events)
    .values({ ...newEventDetails(), status: "published", ...changes, id, ownerId: A });
  return id;
}

const read = (eventId: string) => getManaged.execute({ actorId: A, eventId });
const dashboardOf = async (eventId: string) => (await read(eventId)).dashboard;

const addTicket = (eventId: string, changes: Partial<ReturnType<typeof newTicketProps>>) =>
  ticketRepository.save(Ticket.restore({ ...newTicketProps(eventId), ...changes }));

/** Compra pelos dois canais, alternados. */
const buy = (eventId: string, index: number) =>
  purchase.execute({
    eventId,
    cardNumber: CARDS.approvedFast,
    buyer: index % 2 ? partnerBuyer() : showcaseBuyer(A),
  });

/** Lê sem parar enquanto a operação acontece, e mais uma vez depois. */
async function readDuring(eventId: string, operation: () => Promise<unknown>) {
  let finished = false;
  const running = operation().finally(() => (finished = true));
  const readings: GetManagedEventOutput[] = [];
  while (!finished) readings.push(await read(eventId));
  await running;
  readings.push(await read(eventId));
  return readings;
}

describe("painel no PostgreSQL", () => {
  it("numeros batem com os ingressos", async () => {
    const [target, other] = [await newEvent(), await newEvent()];
    const checkedInAt = new Date();
    for (const buyer of [{}, { accountId: A, buyerEmail: null }]) {
      for (const status of ["pending", "confirmed", "declined", "cancelled", "refunded"]) {
        await addTicket(target, { ...buyer, status });
      }
      await addTicket(target, { ...buyer, status: "confirmed", pricePaidCents: 15_000, checkedInAt });
      await addTicket(target, { ...buyer, status: "refunded", checkedInAt });
    }
    await addTicket(other, { status: "confirmed", checkedInAt });

    expect(await dashboardOf(target)).toStrictEqual({
      confirmed: 4,
      pending: 2,
      checkedIn: 2,
      availableSeats: 94,
      revenueCents: 50_000,
      refunded: 4,
    });
  });

  it.each(["draft", "published"] as const)("evento sem ingressos: %s", async (status) => {
    const id = await newEvent({ status, capacity: 87 });
    expect(await dashboardOf(id)).toStrictEqual({ ...ZEROS, availableSeats: 87 });
  });

  it("outro organizador nao le os numeros", async () => {
    const id = await newEvent();
    await addTicket(id, { status: "confirmed" });
    await expect(getManaged.execute({ actorId: B, eventId: id })).rejects.toThrow(
      EventNotFoundError,
    );
  });

  it("soma a maior receita possivel sem perder centavos", async () => {
    const id = await newEvent({ capacity: 100_000 });
    await database.db.execute(sql`
      insert into tickets
        (id, event_id, code, channel, buyer_email, status, price_paid_cents, purchased_at)
      select gen_random_uuid(), ${id}, 'ZZZ' || upper(lpad(to_hex(n), 5, '0')), 'partner',
        'ana@exemplo.com', 'confirmed', 10000000, now()
      from generate_series(1, 100000) as n`);
    expect(await dashboardOf(id)).toStrictEqual({
      ...ZEROS,
      confirmed: 100_000,
      revenueCents: 1_000_000_000_000,
    });
  });
});

describe("leituras durante outras operacoes", () => {
  it("leituras durante compras e respostas sao coerentes", async () => {
    const id = await newEvent();
    const readings = await readDuring(id, () =>
      Promise.all(
        Array.from({ length: 30 }, async (_, index) => {
          const { ticketId } = await buy(id, index);
          await settle.execute({ ticketId, approved: index % 3 !== 0 });
        }),
      ),
    );
    for (const { dashboard } of readings) {
      const { confirmed, pending, availableSeats, revenueCents } = dashboard;
      expect(confirmed + pending + availableSeats).toBe(100);
      expect(revenueCents).toBe(confirmed * 10_000);
    }
    // Sem uma leitura no meio, o teste não provaria nada.
    expect(readings.some(({ dashboard }) => dashboard.pending > 0)).toBe(true);
    expect(readings.at(-1)!.dashboard).toStrictEqual({
      ...ZEROS,
      confirmed: 20,
      availableSeats: 80,
      revenueCents: 200_000,
    });
  });

  it.each(ROUNDS)("leituras durante o cancelamento sao coerentes: rodada %i", async () => {
    const id = await newEvent();
    for (let index = 0; index < 20; index++) {
      const { ticketId } = await buy(id, index);
      if (index % 2) await settle.execute({ ticketId, approved: true });
    }
    await database.db
      .update(tickets)
      .set({ checkedInAt: new Date() })
      .where(and(eq(tickets.eventId, id), eq(tickets.status, "confirmed")));
    const before = await read(id);
    expect(before.status).toBe("published");
    expect(before.dashboard).toStrictEqual({
      confirmed: 10,
      pending: 10,
      checkedIn: 10,
      availableSeats: 80,
      revenueCents: 100_000,
      refunded: 0,
    });
    const after = {
      ...before,
      status: "cancelled",
      dashboard: { ...ZEROS, refunded: 10 },
    };

    const readings = await readDuring(id, () => cancel.execute({ actorId: A, eventId: id }));
    for (const reading of readings) {
      expect(reading).toStrictEqual(reading.status === "published" ? before : after);
    }
    expect(readings.at(-1)).toStrictEqual(after);
  });
});
