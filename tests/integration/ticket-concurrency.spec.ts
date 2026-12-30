import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { InvalidEventError } from "@/src/domain/event/errors";
import { SoldOutError } from "@/src/domain/ticket/errors";
import { SimulatedPaymentGateway } from "@/src/infra/gateway/simulated-payment.gateway";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { EditEventUseCase } from "@/src/usecase/event/edit-event.usecase";
import { PurchaseTicketUseCase } from "@/src/usecase/ticket/purchase-ticket.usecase";
import { SettleTicketUseCase } from "@/src/usecase/ticket/settle-ticket.usecase";
import { newEventDetails } from "../fixtures/events";
import { CARDS, partnerBuyer, showcaseBuyer } from "../fixtures/tickets";
import { createTestDatabase } from "./test-database";

const ROUNDS = Array.from({ length: 10 }, (_, index) => index + 1);
const ACCOUNT = AccountId.generate().value;

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let purchase: PurchaseTicketUseCase;
let edit: EditEventUseCase;
let settle: SettleTicketUseCase;

beforeAll(async () => {
  database = await createTestDatabase();
  const { db } = database;
  const unitOfWork = new DrizzleUnitOfWork(db);
  const eventRepository = new EventDrizzleRepository(db);
  const ticketRepository = new TicketDrizzleRepository(db);
  purchase = new PurchaseTicketUseCase(
    unitOfWork,
    eventRepository,
    ticketRepository,
    new SimulatedPaymentGateway(db, { fastMs: 0, slowMs: 0 }),
  );
  settle = new SettleTicketUseCase(unitOfWork, eventRepository, ticketRepository);
  edit = new EditEventUseCase(unitOfWork, eventRepository, ticketRepository);
  await db.insert(accounts).values({
    id: ACCOUNT,
    name: "Conta",
    email: `${ACCOUNT}@exemplo.com`,
    passwordHash: "hash",
    role: "organizer",
  });
});

afterAll(() => database?.drop());

async function newEvent(capacity: number) {
  const details = { ...newEventDetails(), capacity };
  const id = randomUUID();
  await database.db
    .insert(events)
    .values({ ...details, id, ownerId: ACCOUNT, status: "published" });
  return { id, details };
}

/** Compra pelos dois canais, alternados. */
function buy(eventId: string, index: number) {
  return purchase.execute({
    eventId,
    cardNumber: CARDS.approvedFast,
    buyer: index % 2 ? partnerBuyer() : showcaseBuyer(ACCOUNT),
  });
}

describe("operacoes simultaneas no mesmo evento", () => {
  it.each(ROUNDS)("30 compras simultaneas em 5 vagas criam 5 ingressos: rodada %i", async () => {
    const { id } = await newEvent(5);
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, (_, index) => buy(id, index)),
    );
    const refusals = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : [],
    );
    expect(refusals).toHaveLength(25);
    for (const reason of refusals) expect(reason).toBeInstanceOf(SoldOutError);

    const rows = await database.db.select().from(tickets).where(eq(tickets.eventId, id));
    expect(rows).toHaveLength(5);
    expect(new Set(rows.map(({ code }) => code)).size).toBe(5);
  });

  it.each(ROUNDS)("reduzir a lotacao durante compras nunca deixa excesso: rodada %i", async (round) => {
    const { id, details } = await newEvent(10);
    const operations = Array.from({ length: 20 }, (_, index) => () => buy(id, index) as Promise<unknown>);
    // A edição entra em uma posição diferente a cada rodada.
    operations.splice(round, 0, () =>
      edit.execute({ actorId: ACCOUNT, eventId: id, ...details, capacity: 5 }),
    );
    const results = await Promise.allSettled(operations.map((start) => start()));
    const [editing] = results.splice(round, 1);
    for (const result of results) {
      if (result.status === "rejected") expect(result.reason).toBeInstanceOf(SoldOutError);
    }
    if (editing.status === "rejected") expect(editing.reason).toBeInstanceOf(InvalidEventError);

    const [{ capacity }] = await database.db.select().from(events).where(eq(events.id, id));
    expect(capacity).toBe(editing.status === "fulfilled" ? 5 : 10);
    const occupied = await database.db.$count(
      tickets,
      and(eq(tickets.eventId, id), inArray(tickets.status, ["pending", "confirmed"])),
    );
    expect(occupied).toBe(capacity);
  });

  it("resposta simultanea repetida muda o ingresso uma vez", async () => {
    const { db } = database;
    // Conta no próprio banco cada mudança de estado.
    await db.execute(sql`create table status_changes (ticket_id uuid, status text)`);
    await db.execute(sql`
      create function log_status_change() returns trigger language plpgsql as $$
      begin
        insert into status_changes values (new.id, new.status);
        return new;
      end $$`);
    await db.execute(sql`
      create trigger log_status_change after update on tickets
      for each row execute function log_status_change()`);

    const { id } = await newEvent(5);
    const { ticketId } = await buy(id, 0);
    // Metade das respostas contradiz a outra: vale só a primeira.
    await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        settle.execute({ ticketId, approved: index % 2 === 0 }),
      ),
    );
    const { rows } = await db.execute(sql`select * from status_changes`);
    const [ticket] = await db.select().from(tickets).where(eq(tickets.id, ticketId));
    expect(rows).toEqual([{ ticket_id: ticketId, status: ticket.status }]);
    expect(["confirmed", "declined"]).toContain(ticket.status);
  });
});
