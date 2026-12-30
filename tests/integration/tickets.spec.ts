import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import { SoldOutError } from "@/src/domain/ticket/errors";
import type { PaymentGateway } from "@/src/domain/ticket/payment.gateway";
import { TicketId } from "@/src/domain/ticket/ticket-id.vo";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { SimulatedPaymentAnswers } from "@/src/infra/gateway/simulated-payment-answers";
import { SimulatedPaymentGateway } from "@/src/infra/gateway/simulated-payment.gateway";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { accounts } from "@/src/infra/persistence/schema/accounts";
import { events } from "@/src/infra/persistence/schema/events";
import { simulatedCharges } from "@/src/infra/persistence/schema/simulated-charges";
import { tickets } from "@/src/infra/persistence/schema/tickets";
import { EventDrizzleQueries } from "@/src/infra/queries/event/event.drizzle-queries";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { PurchaseTicketUseCase } from "@/src/usecase/ticket/purchase-ticket.usecase";
import { SettleTicketUseCase } from "@/src/usecase/ticket/settle-ticket.usecase";
import { newEventDetails } from "../fixtures/events";
import { CARDS, newTicketProps, partnerBuyer, showcaseBuyer } from "../fixtures/tickets";
import { createTestDatabase } from "./test-database";

const ACCOUNT = AccountId.generate().value;

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let repository: TicketDrizzleRepository;
let settle: SettleTicketUseCase;
let answers: SimulatedPaymentAnswers;

beforeAll(async () => {
  database = await createTestDatabase();
  repository = new TicketDrizzleRepository(database.db);
  settle = new SettleTicketUseCase(
    new DrizzleUnitOfWork(database.db),
    new EventDrizzleRepository(database.db),
    repository,
  );
  answers = new SimulatedPaymentAnswers(database.db, (answer) => settle.execute(answer));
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

describe("compra e liquidacao no PostgreSQL", () => {
  const immediate = () => new SimulatedPaymentGateway(database.db, { fastMs: 0, slowMs: 60_000 });

  function buy(
    eventId: string,
    cardNumber = CARDS.approvedFast,
    gateway: PaymentGateway = immediate(),
    buyer = partnerBuyer(),
  ) {
    return new PurchaseTicketUseCase(
      new DrizzleUnitOfWork(database.db),
      new EventDrizzleRepository(database.db),
      repository,
      gateway,
    ).execute({ eventId, cardNumber, buyer });
  }

  async function chargeOf(ticketId: string) {
    const [row] = await database.db
      .select()
      .from(simulatedCharges)
      .where(eq(simulatedCharges.ticketId, ticketId));
    return row;
  }

  const statusOf = async (ticketId: string) => (await stored(ticketId)).status;

  afterEach(() => vi.restoreAllMocks());

  it("guarda a cobranca com o ingresso, e so a que venceu e entregue", async () => {
    const eventId = await saveEvent();
    const fast = await buy(eventId, CARDS.approvedFast);
    const refused = await buy(eventId, CARDS.other);
    const slow = await buy(eventId, CARDS.approvedSlow);
    const { purchasedAt } = await stored(slow.ticketId);
    expect(await chargeOf(slow.ticketId)).toEqual({
      ticketId: slow.ticketId,
      approved: true,
      answersAt: new Date(purchasedAt.getTime() + 60_000),
      answeredAt: null,
    });

    await answers.deliverDue();
    expect(await statusOf(fast.ticketId)).toBe("confirmed");
    expect(await statusOf(refused.ticketId)).toBe("declined");
    expect(await statusOf(slow.ticketId)).toBe("pending");
    expect((await chargeOf(fast.ticketId)).answeredAt).toBeInstanceOf(Date);
    expect((await chargeOf(slow.ticketId)).answeredAt).toBeNull();
  });

  it("recusa libera a vaga", async () => {
    const eventId = await saveEvent({ capacity: 1 });
    await buy(eventId, CARDS.declinedFast);
    await expect(buy(eventId)).rejects.toThrow(SoldOutError);
    await answers.deliverDue();
    await expect(buy(eventId)).resolves.toMatchObject({ status: "pending" });
  });

  it("resposta atrasada nao muda ingresso cancelado", async () => {
    const { ticketId } = await buy(await saveEvent());
    await database.db.update(tickets).set({ status: "cancelled" }).where(eq(tickets.id, ticketId));
    await answers.deliverDue();
    expect(await statusOf(ticketId)).toBe("cancelled");
    expect((await chargeOf(ticketId)).answeredAt).toBeInstanceOf(Date);
  });

  it("rotina entrega o que venceu antes de iniciar", async () => {
    const { ticketId } = await buy(await saveEvent());
    // O intervalo longo garante que só a primeira passagem aconteça durante o teste.
    const stop = answers.start(60_000);
    try {
      await expect.poll(() => statusOf(ticketId)).toBe("confirmed");
    } finally {
      stop();
    }
  });

  it("falha em uma resposta nao impede as outras", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const eventId = await saveEvent();
    const [first, second] = [await buy(eventId), await buy(eventId)];
    let failures = 1;
    const unstable = new SimulatedPaymentAnswers(database.db, async (answer) => {
      if (answer.ticketId === first.ticketId && failures-- > 0) throw new Error("sem resposta");
      await settle.execute(answer);
    });

    await unstable.deliverDue();
    expect(await statusOf(first.ticketId)).toBe("pending");
    expect(await statusOf(second.ticketId)).toBe("confirmed");
    expect((await chargeOf(first.ticketId)).answeredAt).toBeNull();
    expect(logged).toHaveBeenCalledExactlyOnceWith(
      `Falha ao liquidar o ingresso ${first.ticketId}: sem resposta`,
    );

    await unstable.deliverDue();
    expect(await statusOf(first.ticketId)).toBe("confirmed");
  });

  it("rotina continua depois de uma falha ao ler o banco", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ticketId } = await buy(await saveEvent());
    vi.spyOn(answers, "deliverDue").mockRejectedValueOnce(new Error("banco fora do ar"));
    const stop = answers.start(10);
    try {
      await expect.poll(() => statusOf(ticketId)).toBe("confirmed");
    } finally {
      stop();
    }
  });

  it("falha ao cobrar desfaz o ingresso", async () => {
    const eventId = await saveEvent();
    const gateway = immediate();
    const failing: PaymentGateway = {
      async requestCharge(ticket, card) {
        await gateway.requestCharge(ticket, card);
        throw new Error("gateway fora do ar");
      },
    };
    await expect(buy(eventId, CARDS.approvedFast, failing)).rejects.toThrow("gateway fora do ar");
    expect(await database.db.$count(tickets)).toBe(0);
    expect(await database.db.$count(simulatedCharges)).toBe(0);
  });

  it("numero do cartao nao fica no banco", async () => {
    // Lê todas as colunas das duas tabelas.
    const cardNumber = "4539578763621486";
    const eventId = await saveEvent();
    await buy(eventId, cardNumber);
    await buy(eventId, cardNumber, immediate(), showcaseBuyer(ACCOUNT));
    const rows = [
      ...(await database.db.select().from(tickets)),
      ...(await database.db.select().from(simulatedCharges)),
    ];
    expect(rows).toHaveLength(4);
    expect(JSON.stringify(rows)).not.toContain(cardNumber);
  });
});
