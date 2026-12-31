import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventStatusName } from "@/src/domain/event/event-status.vo";
import { Event } from "@/src/domain/event/event.entity";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { EventDrizzleQueries } from "@/src/infra/queries/event/event.drizzle-queries";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { EditEventUseCase } from "@/src/usecase/event/edit-event.usecase";
import { newEventDetails } from "../fixtures/events";
import { createTestDatabase } from "./test-database";

const A = AccountId.generate();
const B = AccountId.generate();

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let repository: EventDrizzleRepository;
let queries: EventDrizzleQueries;
let unitOfWork: DrizzleUnitOfWork;

beforeAll(async () => {
  database = await createTestDatabase();
  repository = new EventDrizzleRepository(database.db);
  queries = new EventDrizzleQueries(database.db);
  unitOfWork = new DrizzleUnitOfWork(database.db);
  await database.db.insert(accounts).values(
    [A, B].map(({ value }) => ({
      id: value,
      name: "Organizador",
      email: `${value}@exemplo.com`,
      passwordHash: "hash",
      role: "organizer" as const,
    })),
  );
});

afterAll(() => database?.drop());
beforeEach(() => database.db.delete(events));

function newRow(changes: Partial<typeof events.$inferInsert> = {}) {
  return {
    ...newEventDetails(),
    id: randomUUID() as string,
    ownerId: A.value,
    status: "draft" as EventStatusName,
    createdAt: new Date("2026-12-30T12:00:00Z"),
    ...changes,
  };
}

async function saveNew(changes: Partial<typeof events.$inferInsert> = {}) {
  const row = newRow(changes);
  await repository.save(Event.restore(row));
  return row;
}

async function stored(id: string) {
  const [row] = await database.db.select().from(events).where(eq(events.id, id));
  return row;
}

/** Espera até alguma consulta deste banco ficar parada por um bloqueio. */
async function waitForBlockedQuery() {
  await expect
    .poll(async () => {
      const { rows } = await database.db.execute(
        sql`select 1 from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'`,
      );
      return rows.length;
    })
    .toBe(1);
}

describe("eventos no PostgreSQL", () => {
  it("salva e restaura todos os campos", async () => {
    const row = await saveNew({ startsAt: new Date("2030-06-16T00:00:30.123Z") });
    expect(await stored(row.id)).toEqual(row);

    const found = await repository.findByIdForUpdate(EventId.from(row.id));
    expect(found).toMatchObject(row);
    await expect(repository.findByIdForUpdate(EventId.generate())).resolves.toBeNull();
  });

  it("vitrine traz so publicados em ordem de inicio", async () => {
    const later = await saveNew({
      status: "published",
      startsAt: new Date("2031-01-01T00:00:00Z"),
    });
    const same = [await saveNew({ status: "published" }), await saveNew({ status: "published" })];
    const hidden = [await saveNew(), await saveNew({ status: "cancelled" })];

    const expected = [...same.sort((a, b) => (a.id < b.id ? -1 : 1)), later];
    expect(await queries.listOnSale()).toEqual(
      expected.map(({ id, name, startsAt, location, priceCents, capacity }) => ({
        id,
        name,
        startsAt,
        location,
        priceCents,
        availableSeats: capacity,
      })),
    );
    await expect(queries.findOnSale(EventId.from(later.id))).resolves.toMatchObject({
      name: later.name,
    });
    for (const { id } of hidden) {
      await expect(queries.findOnSale(EventId.from(id))).resolves.toBeNull();
    }
  });

  it("lista e detalhe trazem so eventos do dono", async () => {
    const later = await saveNew({ startsAt: new Date("2031-01-01T00:00:00Z") });
    const sooner = await saveNew({ status: "cancelled" });
    const other = await saveNew({ ownerId: B.value });

    expect(await queries.listByOwner(A)).toEqual(
      [sooner, later].map(({ id, name, startsAt, status }) => ({ id, name, startsAt, status })),
    );
    const { id, name, startsAt, location, capacity, priceCents, status } = later;
    await expect(queries.findByOwner(EventId.from(id), A)).resolves.toEqual({
      id,
      name,
      startsAt,
      location,
      capacity,
      priceCents,
      status,
      tickets: { confirmed: 0, pending: 0, checkedIn: 0, refunded: 0, revenueCents: 0 },
    });
    await expect(queries.findByOwner(EventId.from(id), B)).resolves.toBeNull();
    await expect(queries.findByOwner(EventId.from(other.id), A)).resolves.toBeNull();
  });

  it("editar durante a publicacao nao volta a rascunho", async () => {
    const row = await saveNew();
    const edit = new EditEventUseCase(unitOfWork, repository, new TicketDrizzleRepository(database.db));
    const changes = newEventDetails();
    let finished = false;
    // A promessa começa aqui fora: dentro de `run`, a edição usaria a mesma transação.
    let startEdit = () => {};
    const editing = new Promise<void>((resolve) => (startEdit = resolve))
      .then(() => edit.execute({ actorId: A.value, eventId: row.id, ...changes }))
      .then(() => (finished = true));

    await unitOfWork.run(async () => {
      const event = await repository.findByIdForUpdate(EventId.from(row.id));
      startEdit();
      await waitForBlockedQuery();
      expect(finished).toBe(false);
      event!.publish();
      await repository.save(event!);
    });
    await editing;

    expect(await stored(row.id)).toMatchObject({ ...changes, status: "published" });
  });

  it("falha na transacao nao altera o evento", async () => {
    const row = await saveNew();
    await expect(
      unitOfWork.run(async () => {
        const event = await repository.findByIdForUpdate(EventId.from(row.id));
        event!.publish();
        await repository.save(event!);
        throw new Error("falha depois de salvar");
      }),
    ).rejects.toThrow("falha depois de salvar");
    expect(await stored(row.id)).toEqual(row);
  });

  it.each([
    ["events_capacity_check", { capacity: 0 }],
    ["events_capacity_check", { capacity: 100_001 }],
    ["events_price_cents_check", { priceCents: 0 }],
    ["events_price_cents_check", { priceCents: 10_000_001 }],
    ["events_status_check", { status: "deleted" as EventStatusName }],
    ["events_owner_id_fkey", { ownerId: randomUUID() }],
  ])("o banco recusa lotacao, preco e estado invalidos: %s %j", async (constraint, changes) => {
    await expect(database.db.insert(events).values(newRow(changes))).rejects.toMatchObject({
      cause: { constraint },
    });
  });
});
