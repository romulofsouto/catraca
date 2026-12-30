import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ORGANIZER_A } from "../fixtures/accounts";
import { PARTNER_KEY, partnerHeaders } from "../fixtures/partner";
import { createEvent, logIn, publishEvent } from "./support";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const EVENTS = "/api/partner/events";
const ticketPath = (id: string) => `/api/partner/tickets/${id}`;

type Reply = { status: number; body: unknown };
type ListedEvent = { id: string; availableSeats: number };

/** Uma requisição como a de um parceiro, fora do navegador. */
async function call(path: string, init: RequestInit = { headers: partnerHeaders() }) {
  const response = await fetch(`${BASE_URL}${path}`, init);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("cache-control")).toContain("no-store");
  return { status: response.status, body: await response.json() } as Reply;
}

const refusal = (status: number, error: string): Reply => ({ status, body: { error } });
const UNAUTHORIZED = refusal(401, "unauthorized");

async function listed(id: string) {
  const { status, body } = await call(EVENTS);
  expect(status).toBe(200);
  return (body as ListedEvent[]).find((event) => event.id === id);
}

test.describe("acesso", () => {
  test("sem chave ou com chave inválida, as consultas não respondem", async () => {
    for (const path of [EVENTS, ticketPath(randomUUID())]) {
      expect(await call(path, {})).toEqual(UNAUTHORIZED);
      for (const key of ["", "chave-errada", `${PARTNER_KEY}x`]) {
        expect(await call(path, { headers: partnerHeaders(key) })).toEqual(UNAUTHORIZED);
      }
    }
  });
});

test.describe("consultas", () => {
  test("o evento entra na lista quando é publicado, com os campos do contrato", async ({ page }) => {
    await logIn(page, ORGANIZER_A);
    const event = await createEvent(page);
    expect(await listed(event.id)).toBeUndefined();

    await publishEvent(page);
    expect(await listed(event.id)).toStrictEqual({
      id: event.id,
      name: event.name,
      startsAt: "2030-06-15T21:00:00-03:00",
      priceCents: 10_000,
      availableSeats: 100,
    });
  });

  test("ingresso inexistente e ID mal formado", async () => {
    for (const id of [randomUUID(), "abc"]) {
      expect(await call(ticketPath(id))).toEqual(refusal(404, "ticket_not_found"));
    }
  });
});
