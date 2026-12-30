import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { Client } from "pg";
import { newEmail, ORGANIZER_A, PARTICIPANT } from "../fixtures/accounts";
import type { EventForm } from "../fixtures/events";
import { newPurchaseBody, PARTNER_KEY, partnerHeaders } from "../fixtures/partner";
import { CARDS } from "../fixtures/tickets";
import { createEvent, fillEvent, logIn, publishEvent } from "./support";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const EVENTS = "/api/partner/events";
const ticketPath = (id: string) => `/api/partner/tickets/${id}`;
const purchasePath = (eventId: string) => `${EVENTS}/${eventId}/purchases`;
const SOLD_OUT = "Ingressos esgotados";

type Reply = { status: number; body: unknown };
type ListedEvent = { id: string; priceCents: number; availableSeats: number };
type Purchase = { ticketId: string; code: string; status: string };

/** Uma requisição como a de um parceiro, fora do navegador. */
async function call(path: string, init: RequestInit = { headers: partnerHeaders() }) {
  const response = await fetch(`${BASE_URL}${path}`, init);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("cache-control")).toContain("no-store");
  return { status: response.status, body: await response.json() } as Reply;
}

/** Envia a compra; um texto vai como está, para testar corpos ilegíveis. */
function buy(eventId: string, body: unknown = newPurchaseBody(), headers: HeadersInit = partnerHeaders()) {
  return call(purchasePath(eventId), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function buyAccepted(eventId: string, card?: string): Promise<Purchase> {
  const { status, body } = await buy(eventId, newPurchaseBody(card));
  expect(status).toBe(202);
  return body as Purchase;
}

const refusal = (status: number, error: string): Reply => ({ status, body: { error } });
const UNAUTHORIZED = refusal(401, "unauthorized");
const INVALID = refusal(422, "invalid_request");
const NOT_AVAILABLE = refusal(404, "event_not_available");
const NO_SEATS = refusal(409, "sold_out");

async function listed(id: string) {
  const { status, body } = await call(EVENTS);
  expect(status).toBe(200);
  return (body as ListedEvent[]).find((event) => event.id === id);
}

const seats = async (id: string) => (await listed(id))?.availableSeats;

async function ticketStatus(id: string) {
  const { status, body } = await call(ticketPath(id));
  expect(status).toBe(200);
  return (body as Purchase).status;
}

/** Só para o que nenhuma tela ou rota mostra ou faz. */
async function query<Row>(statement: string, values: unknown[]): Promise<Row[]> {
  const client = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(statement, values)).rows as Row[];
  } finally {
    await client.end();
  }
}

type TicketRow = {
  id: string;
  code: string;
  channel: string;
  account_id: string | null;
  buyer_email: string | null;
  status: string;
  price_paid_cents: number;
};
const ticketsOf = (eventId: string) =>
  query<TicketRow>("select * from tickets where event_id = $1 order by purchased_at", [eventId]);

/** Evento publicado; quem usa já entrou como organizador. */
async function publishedEvent(page: Page, changes: Partial<EventForm> = {}) {
  const event = await createEvent(page, changes);
  await publishEvent(page);
  return event;
}

/** Participante com a página pública do evento aberta, em outro navegador. */
async function participantAt(browser: Browser, eventId: string) {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, PARTICIPANT);
  await page.goto(`/eventos/${eventId}`);
  return page;
}

async function buyOnShowcase(page: Page, card = CARDS.approvedFast) {
  await page.getByLabel("Número do cartão").fill(card);
  await page.getByRole("button", { name: "Comprar", exact: true }).click();
}

test.beforeEach(({ page }) => logIn(page, ORGANIZER_A));

test.describe("acesso", () => {
  test("a chave é conferida antes de tudo, nas três rotas", async ({ page }) => {
    const event = await publishedEvent(page);
    const invalidKeys = ["", "chave-errada", `${PARTNER_KEY}x`].map(partnerHeaders);
    for (const headers of [{}, ...invalidKeys]) {
      for (const path of [EVENTS, ticketPath(randomUUID())]) {
        expect(await call(path, { headers })).toEqual(UNAUTHORIZED);
      }
      for (const body of [newPurchaseBody(), { cardNumber: "123" }, "{"]) {
        expect(await buy(event.id, body, headers)).toEqual(UNAUTHORIZED);
      }
      expect(await buy(randomUUID(), newPurchaseBody(), headers)).toEqual(UNAUTHORIZED);
    }
    expect(await ticketsOf(event.id)).toEqual([]);
  });
});

test.describe("eventos à venda", () => {
  test("o evento entra na lista quando é publicado, com os campos do contrato", async ({ page }) => {
    const event = await createEvent(page);
    expect(await listed(event.id)).toBeUndefined();
    expect(await buy(event.id)).toEqual(NOT_AVAILABLE);

    await publishEvent(page);
    expect(await listed(event.id)).toStrictEqual({
      id: event.id,
      name: event.name,
      startsAt: "2030-06-15T21:00:00-03:00",
      priceCents: 10_000,
      availableSeats: 100,
    });
    await buyAccepted(event.id);
    expect(await seats(event.id)).toBe(99);
  });

  test("preço e lotação novos valem na lista e só nas próximas compras", async ({ page }) => {
    const event = await publishedEvent(page);
    await buyAccepted(event.id);
    await page.goto(event.path);
    await fillEvent(page, { price: "150,00", capacity: "3" });
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByText("Alterações salvas")).toBeVisible();

    expect(await listed(event.id)).toMatchObject({ priceCents: 15_000, availableSeats: 2 });
    await buyAccepted(event.id);
    const paid = (await ticketsOf(event.id)).map((ticket) => ticket.price_paid_cents);
    expect(paid).toEqual([10_000, 15_000]);
  });
});

test.describe("compra", () => {
  test("nasce pendente, sem vínculo com conta, e depois é confirmada", async ({ page }) => {
    const event = await publishedEvent(page);
    const { status, body } = await buy(event.id, {
      buyerEmail: PARTICIPANT.email,
      cardNumber: CARDS.approvedFast,
    });
    expect(status).toBe(202);
    expect(body).toStrictEqual({
      ticketId: expect.any(String),
      code: expect.stringMatching(/^[A-Z0-9]{8}$/),
      status: "pending",
    });
    const { ticketId, code } = body as Purchase;
    expect(await ticketsOf(event.id)).toMatchObject([
      { id: ticketId, code, channel: "partner", account_id: null, buyer_email: PARTICIPANT.email },
    ]);

    await expect.poll(() => ticketStatus(ticketId), { timeout: 5_000 }).toBe("confirmed");
    expect(await call(ticketPath(ticketId))).toStrictEqual({
      status: 200,
      body: { ticketId, code, eventId: event.id, status: "confirmed", checkedIn: false },
    });
  });

  test("corpo inválido não cria ingresso", async ({ page }) => {
    const event = await publishedEvent(page);
    const valid = { buyerEmail: newEmail(), cardNumber: CARDS.approvedFast };
    const { buyerEmail, cardNumber } = valid;
    const refused = [
      { cardNumber },
      { buyerEmail },
      ...["ana", "ana@", ""].map((email) => ({ ...valid, buyerEmail: email })),
      ...[
        "123",
        "400000000000001",
        "40000000000000001",
        "400000000000000a",
        "4000 0000 0000 0001",
        Number(cardNumber),
      ].map((card) => ({ ...valid, cardNumber: card })),
      "",
      "{",
      JSON.stringify(valid).slice(0, -1),
      "[]",
      "null",
      '"texto"',
      [valid],
    ];
    for (const body of refused) {
      expect(await buy(event.id, body), JSON.stringify(body)).toEqual(INVALID);
    }
    expect(await ticketsOf(event.id)).toEqual([]);
  });

  test("corpo, evento e vaga são conferidos nesta ordem", async ({ page }) => {
    const draft = await createEvent(page);
    const full = await publishedEvent(page, { capacity: "1" });
    await buyAccepted(full.id);
    const cancelled = await publishedEvent(page);
    // O cancelamento pela tela chega com a F06.
    await query("update events set status = 'cancelled' where id = $1", [cancelled.id]);

    const unavailable = [draft.id, cancelled.id, randomUUID(), "abc"];
    for (const id of [...unavailable, full.id]) {
      expect(await buy(id, { ...newPurchaseBody(), cardNumber: "123" })).toEqual(INVALID);
      expect(await buy(id, { ...newPurchaseBody(), buyerEmail: "ana" })).toEqual(INVALID);
      expect(await buy(id, "{")).toEqual(INVALID);
    }
    for (const id of unavailable) expect(await buy(id)).toEqual(NOT_AVAILABLE);
    expect(await buy(full.id)).toEqual(NO_SEATS);

    expect(await listed(cancelled.id)).toBeUndefined();
    expect(await seats(full.id)).toBe(0);
    expect(await ticketsOf(full.id)).toHaveLength(1);
    for (const id of [draft.id, cancelled.id]) expect(await ticketsOf(id)).toEqual([]);
  });
});

test.describe("vagas", () => {
  test("30 compras simultâneas para 5 vagas, em 10 rodadas", async ({ page }) => {
    test.setTimeout(120_000);
    for (let round = 1; round <= 10; round++) {
      const event = await publishedEvent(page, { capacity: "5" });
      const replies = await Promise.all(Array.from({ length: 30 }, () => buy(event.id)));
      const accepted = replies.filter(({ status }) => status === 202);
      const refused = replies.filter(({ status }) => status !== 202);
      expect(accepted, `rodada ${round}`).toHaveLength(5);
      expect(refused).toEqual(Array(25).fill(NO_SEATS));

      const codes = accepted.map(({ body }) => (body as Purchase).code);
      expect(new Set(codes).size).toBe(5);
      expect((await ticketsOf(event.id)).map(({ code }) => code).sort()).toEqual(codes.sort());
      expect(await seats(event.id)).toBe(0);
    }
  });

  test("a última vaga vendida pela API fecha a vitrine, e a recusa a devolve", async ({
    page,
    browser,
  }) => {
    test.setTimeout(60_000);
    const event = await publishedEvent(page, { capacity: "2" });
    await buyAccepted(event.id);
    const participant = await participantAt(browser, event.id);
    expect(await seats(event.id)).toBe(1);

    const { ticketId } = await buyAccepted(event.id, CARDS.declinedSlow);
    expect(await seats(event.id)).toBe(0);
    expect(await buy(event.id)).toEqual(NO_SEATS);
    // A página estava aberta desde antes da venda.
    await buyOnShowcase(participant);
    await expect(participant.locator(".aviso", { hasText: SOLD_OUT })).toBeVisible();
    await page.goto("/");
    const card = page.getByRole("main").getByRole("link").filter({ hasText: event.name });
    await expect(card.locator(".selo")).toContainText(SOLD_OUT);
    expect(await ticketStatus(ticketId)).toBe("pending");

    await expect.poll(() => ticketStatus(ticketId), { timeout: 20_000 }).toBe("declined");
    expect(await seats(event.id)).toBe(1);
    const next = await buyAccepted(event.id);
    await expect.poll(() => ticketStatus(next.ticketId), { timeout: 5_000 }).toBe("confirmed");
  });

  test("a última vaga vendida na vitrine fecha a API", async ({ page, browser }) => {
    const event = await publishedEvent(page, { capacity: "1" });
    const participant = await participantAt(browser, event.id);
    await buyOnShowcase(participant);
    await expect(participant.locator(".codigo-ingresso")).toBeVisible();
    expect(await seats(event.id)).toBe(0);
    expect(await buy(event.id)).toEqual(NO_SEATS);
  });
});

test.describe("consulta de ingresso", () => {
  test("ingresso inexistente e ID mal formado", async () => {
    for (const id of [randomUUID(), "abc"]) {
      expect(await call(ticketPath(id))).toEqual(refusal(404, "ticket_not_found"));
    }
  });

  test("ingresso da vitrine é encontrado com o mesmo código", async ({ page, browser }) => {
    const event = await publishedEvent(page);
    const participant = await participantAt(browser, event.id);
    // Resposta lenta, para que a primeira consulta ainda o encontre pendente.
    await buyOnShowcase(participant, CARDS.approvedSlow);
    const code = await participant.locator(".codigo-ingresso").innerText();
    await expect(participant.getByRole("article").locator(".selo")).toContainText("pendente");
    const [ticket] = await ticketsOf(event.id);
    expect(ticket.channel).toBe("showcase");

    const expected = { ticketId: ticket.id, code, eventId: event.id, checkedIn: false };
    expect(await call(ticketPath(ticket.id))).toStrictEqual({
      status: 200,
      body: { ...expected, status: "pending" },
    });
    await expect.poll(() => ticketStatus(ticket.id), { timeout: 20_000 }).toBe("confirmed");
  });

  test("mostra os estados finais", async ({ page }) => {
    const event = await publishedEvent(page);
    for (const status of ["declined", "cancelled", "refunded"]) {
      const { ticketId, code } = await buyAccepted(event.id, CARDS.approvedSlow);
      await query("update tickets set status = $2 where id = $1", [ticketId, status]);
      expect(await call(ticketPath(ticketId))).toStrictEqual({
        status: 200,
        body: { ticketId, code, eventId: event.id, status, checkedIn: false },
      });
    }
  });
});
