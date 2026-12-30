import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { simulatedCharges } from "@/src/infra/persistence/schema/simulated-charges";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { EventDrizzleQueries } from "@/src/infra/queries/event/event.drizzle-queries";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { newEventDetails } from "../fixtures/events";
import { newTicketProps } from "../fixtures/tickets";
import { createTestDatabase } from "./test-database";

const ACCOUNT = AccountId.generate().value;

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let repository: TicketDrizzleRepository;

beforeAll(async () => {
  database = await createTestDatabase();
  repository = new TicketDrizzleRepository(database.db);
  await database.db.insert(accounts).values({
    id: ACCOUNT,
    name: "Conta",
    email: `${ACCOUNT}@exemplo.com`,
    passwordHash: "hash",
    role: "organizer",
  });
});

afterAll(() => database?.drop());

beforeEach(async () => {
  await database.db.delete(simulatedCharges);
  await database.db.delete(tickets);
  await database.db.delete(events);
});

async function saveEvent(changes: Partial<typeof events.$inferInsert> = {}): Promise<string> {
  const id = randomUUID();
  await database.db.insert(events).values({
    ...newEventDetails(),
    id,
    ownerId: ACCOUNT,
    status: "published",
    ...changes,
  });
  return id;
}

async function stored(id: string) {
  const [row] = await database.db.select().from(tickets).where(eq(tickets.id, id));
  return row;
}

describe("ingressos no PostgreSQL", () => {
  it("salva e restaura os dois canais, e depois so muda o estado", async () => {
    const eventId = await saveEvent();
    const partner = newTicketProps(eventId);
    const showcase = { ...newTicketProps(eventId), accountId: ACCOUNT, buyerEmail: null };
    for (const [props, channel] of [
      [partner, "partner"],
      [showcase, "showcase"],
    ] as const) {
      await repository.save(Ticket.restore(props));
      expect(await stored(props.id)).toEqual({ ...props, channel });

      const found = await repository.findById(TicketId.from(props.id));
      expect(found).toMatchObject({ ...props, channel });
      found!.settle(true);
      await repository.save(found!);
      expect(await stored(props.id)).toEqual({ ...props, channel, status: "confirmed" });
    }
    await expect(repository.findById(TicketId.generate())).resolves.toBeNull();
  });

  it("vitrine traz as vagas disponiveis", async () => {
    const queries = new EventDrizzleQueries(database.db);
    const [mixed, empty, full] = [
      await saveEvent({ capacity: 5, startsAt: new Date("2030-01-01T00:00:00Z") }),
      await saveEvent({ capacity: 7, startsAt: new Date("2030-01-02T00:00:00Z") }),
      await saveEvent({ capacity: 1, startsAt: new Date("2030-01-03T00:00:00Z") }),
    ];
    for (const status of ["pending", "confirmed", "declined", "cancelled", "refunded"]) {
      await repository.save(Ticket.restore({ ...newTicketProps(mixed), status }));
    }
    await repository.save(Ticket.restore(newTicketProps(full)));

    await expect(repository.countOccupied(EventId.from(mixed))).resolves.toBe(2);
    await expect(repository.countOccupied(EventId.from(empty))).resolves.toBe(0);
    const listed = await queries.listOnSale();
    expect(listed.map(({ id, availableSeats }) => [id, availableSeats])).toEqual([
      [mixed, 3],
      [empty, 7],
      [full, 0],
    ]);
    for (const { id, availableSeats } of listed) {
      await expect(queries.findOnSale(EventId.from(id))).resolves.toMatchObject({ availableSeats });
    }
  });

  it("o banco recusa codigo repetido e comprador trocado", async () => {
    const eventId = await saveEvent();
    const first = { ...newTicketProps(eventId), channel: "partner" as const, status: "pending" as const };
    await database.db.insert(tickets).values(first);
    const both = { accountId: ACCOUNT, buyerEmail: "ana@exemplo.com" };

    for (const [constraint, changes] of [
      ["tickets_code_key", { code: first.code }],
      ["tickets_code_check", { code: "abcdefgh" }],
      ["tickets_code_check", { code: "ABC" }],
      ["tickets_status_check", { status: "deleted" as "pending" }],
      ["tickets_price_paid_cents_check", { pricePaidCents: 0 }],
      ["tickets_price_paid_cents_check", { pricePaidCents: 10_000_001 }],
      ["tickets_buyer_check", { channel: "showcase" as const }],
      ["tickets_buyer_check", { accountId: ACCOUNT, buyerEmail: null }],
      ["tickets_buyer_check", both],
      ["tickets_buyer_check", { ...both, channel: "showcase" as const }],
      ["tickets_buyer_check", { buyerEmail: null }],
      ["tickets_event_id_fkey", { eventId: randomUUID() }],
      [
        "tickets_account_id_fkey",
        { channel: "showcase" as const, accountId: randomUUID(), buyerEmail: null },
      ],
    ] as const) {
      const { id, code } = newTicketProps(eventId);
      await expect(
        database.db.insert(tickets).values({ ...first, id, code, ...changes }),
        `${constraint} ${JSON.stringify(changes)}`,
      ).rejects.toMatchObject({ cause: { constraint } });
    }
    await expect(
      database.db
        .insert(simulatedCharges)
        .values({ ticketId: randomUUID(), approved: true, answersAt: new Date() }),
    ).rejects.toMatchObject({ cause: { constraint: "simulated_charges_ticket_id_fkey" } });
  });
});
