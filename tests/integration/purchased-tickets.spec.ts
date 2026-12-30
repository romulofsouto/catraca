import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { PurchasedTicketDrizzleQueries } from "@/src/infra/queries/ticket/purchased-ticket.drizzle-queries";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { ListPurchasedTicketsUseCase } from "@/src/usecase/ticket/list-purchased-tickets.usecase";
import { PurchaseTicketUseCase } from "@/src/usecase/ticket/purchase-ticket.usecase";
import { newEmail } from "../fixtures/accounts";
import { newEventDetails } from "../fixtures/events";
import { CARDS, newTicketProps, partnerBuyer, showcaseBuyer } from "../fixtures/tickets";
import { createTestDatabase } from "./test-database";

const STATUSES = ["pending", "confirmed", "declined", "cancelled", "refunded"];

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let repository: TicketDrizzleRepository;
let list: ListPurchasedTicketsUseCase;
let account: { id: string; email: string };

beforeAll(async () => {
  database = await createTestDatabase();
  repository = new TicketDrizzleRepository(database.db);
  list = new ListPurchasedTicketsUseCase(new PurchasedTicketDrizzleQueries(database.db));
});

afterAll(() => database?.drop());

beforeEach(async () => {
  account = await saveAccount("participant");
});

async function saveAccount(role: "participant" | "organizer") {
  const saved = { id: randomUUID() as string, email: newEmail() };
  await database.db
    .insert(accounts)
    .values({ ...saved, name: "Conta", passwordHash: "hash", role });
  return saved;
}

async function saveEvent(changes: Partial<typeof events.$inferInsert> = {}) {
  const event = {
    ...newEventDetails(),
    id: randomUUID() as string,
    ownerId: (await saveAccount("organizer")).id,
    status: "published" as const,
    ...changes,
  };
  await database.db.insert(events).values(event);
  return event;
}

async function saveTicket(
  eventId: string,
  changes: Partial<ReturnType<typeof newTicketProps>> = {},
) {
  const props = {
    ...newTicketProps(eventId),
    accountId: account.id,
    buyerEmail: null,
    ...changes,
  };
  await repository.save(Ticket.restore(props));
  return props;
}

async function listedCodes(actorId = account.id) {
  return (await list.execute({ actorId })).map(({ code }) => code);
}

describe("ingressos comprados no PostgreSQL", () => {
  it("lista os ingressos da conta nos 5 estados", async () => {
    const event = await saveEvent();
    const expected = [];
    for (const status of STATUSES) {
      const { code } = await saveTicket(event.id, { status });
      expected.push({ eventName: event.name, startsAt: event.startsAt, code, status });
    }
    const listed = await list.execute({ actorId: account.id });
    expect(listed).toHaveLength(5);
    expect(listed).toEqual(expect.arrayContaining(expected));
  });

  it("lista do mais recente ao mais antigo", async () => {
    const [one, two] = [await saveEvent(), await saveEvent()];
    const at = (hour: number) => new Date(Date.UTC(2026, 11, 30, hour));
    const middle = [
      await saveTicket(one.id, { purchasedAt: at(13) }),
      await saveTicket(two.id, { purchasedAt: at(13) }),
    ].sort((a, b) => (a.id < b.id ? 1 : -1));
    const newest = await saveTicket(two.id, { purchasedAt: at(14) });
    const oldest = await saveTicket(one.id, { purchasedAt: at(12) });
    const order = [newest, ...middle, oldest].map(({ code }) => code);
    await expect(listedCodes()).resolves.toEqual(order);

    // O UPDATE muda a posição física da linha; a ordem da lista não pode acompanhar.
    for (const { id } of [middle[0], oldest]) {
      await database.db.update(tickets).set({ status: "confirmed" }).where(eq(tickets.id, id));
      await expect(listedCodes()).resolves.toEqual(order);
    }
  });

  it("nao traz ingresso de outra conta", async () => {
    const event = await saveEvent();
    const other = await saveAccount("participant");
    const own = await saveTicket(event.id);
    const theirs = await saveTicket(event.id, { accountId: other.id });
    await expect(listedCodes()).resolves.toEqual([own.code]);
    await expect(listedCodes(other.id)).resolves.toEqual([theirs.code]);
  });

  it("nao traz compra de parceiro com o mesmo e-mail", async () => {
    const event = await saveEvent();
    const purchase = new PurchaseTicketUseCase(
      new DrizzleUnitOfWork(database.db),
      new EventDrizzleRepository(database.db),
      repository,
      { requestCharge: async () => {} },
    );
    const input = { eventId: event.id, cardNumber: CARDS.approvedFast };
    await purchase.execute({ ...input, buyer: partnerBuyer(account.email) });
    await expect(listedCodes()).resolves.toEqual([]);

    const { code } = await purchase.execute({ ...input, buyer: showcaseBuyer(account.id) });
    await expect(listedCodes()).resolves.toEqual([code]);
  });

  it("mostra o nome e a data atuais do evento", async () => {
    const event = await saveEvent();
    await saveTicket(event.id);
    const changes = { name: "Nome novo", startsAt: new Date("2031-01-02T03:00:00Z") };
    await database.db.update(events).set(changes).where(eq(events.id, event.id));
    await expect(list.execute({ actorId: account.id })).resolves.toMatchObject([
      { eventName: changes.name, startsAt: changes.startsAt },
    ]);
  });

  it("mantem ingressos de evento cancelado", async () => {
    const event = await saveEvent();
    const { code } = await saveTicket(event.id);
    await database.db.update(events).set({ status: "cancelled" }).where(eq(events.id, event.id));
    await expect(listedCodes()).resolves.toEqual([code]);
  });

  it("devolve so os campos da tela", async () => {
    await saveTicket((await saveEvent()).id);
    const [item] = await list.execute({ actorId: account.id });
    expect(Object.keys(item).sort()).toEqual(["code", "eventName", "startsAt", "status"]);
  });
});
