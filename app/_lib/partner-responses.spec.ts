import { afterEach, describe, expect, it, vi } from "vitest";
import { InvalidEmailError } from "@/src/domain/account/errors";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import { InvalidPartnerKeyError } from "@/src/domain/partner/errors";
import {
  InvalidCardNumberError,
  InvalidTicketStatusError,
  SoldOutError,
  TicketNotFoundError,
} from "@/src/domain/ticket/errors";
import { newPurchaseBody } from "@/tests/fixtures/partner";
import {
  InvalidRequestBodyError,
  partnerJson,
  readPurchaseBody,
  toErrorResponse,
} from "./partner-responses";

const ROUTE = "POST /api/partner/events/[eventId]/purchases";

afterEach(() => {
  vi.restoreAllMocks();
});

const read = (body: string) =>
  readPurchaseBody(new Request("http://localhost/", { method: "POST", body }));

describe("corpo da compra", () => {
  it("devolve so os dois textos", async () => {
    const body = newPurchaseBody();
    await expect(read(JSON.stringify({ ...body, outro: 1 }))).resolves.toStrictEqual(body);
  });

  const { buyerEmail, cardNumber } = newPurchaseBody();
  it.each([
    "",
    "{",
    JSON.stringify({ buyerEmail, cardNumber }).slice(0, -1),
    "[]",
    "null",
    '"texto"',
    "1",
    JSON.stringify([{ buyerEmail, cardNumber }]),
    JSON.stringify({ buyerEmail }),
    JSON.stringify({ cardNumber }),
    JSON.stringify({ buyerEmail, cardNumber: Number(cardNumber) }),
    JSON.stringify({ buyerEmail: null, cardNumber }),
  ])("corpo aceita so um objeto com dois textos: %s", async (body) => {
    const error = await read(body).catch((caught: unknown) => caught);
    expect(error).toEqual(new InvalidRequestBodyError());
    expect(error).not.toHaveProperty("cause");
  });
});

describe("respostas", () => {
  it("sucesso sai em JSON e sem cache", async () => {
    const response = partnerJson([], 202);
    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual([]);
  });

  it.each([
    [new InvalidPartnerKeyError(), 401, "unauthorized"],
    [new InvalidRequestBodyError(), 422, "invalid_request"],
    [new InvalidCardNumberError(), 422, "invalid_request"],
    [new InvalidEmailError(), 422, "invalid_request"],
    [new EventNotAvailableError(), 404, "event_not_available"],
    [new SoldOutError(), 409, "sold_out"],
    [new TicketNotFoundError(), 404, "ticket_not_found"],
  ])("cada erro conhecido tem status e codigo fixos: %s", async (error, status, code) => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    const response = toErrorResponse(error, ROUTE);
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe(`{"error":"${code}"}`);
    expect(log).not.toHaveBeenCalled();
  });

  it("falha inesperada nao leva valores recebidos ao log", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    const { buyerEmail, cardNumber } = newPurchaseBody();
    const received = `${buyerEmail} ${cardNumber}`;
    const failure = new Error(`Failed query: insert, params: ${received}`, {
      cause: Object.assign(new Error(`Key (${received}) already exists`), { code: "23505" }),
    });
    const response = toErrorResponse(failure, ROUTE);

    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"internal_error"}');
    expect(log.mock.calls).toEqual([[`Falha na API de parceiros em ${ROUTE}: Error (23505)`]]);
  });

  it("erro de dominio fora da tabela e o que nao e erro tambem sao falhas", () => {
    vi.spyOn(console, "error").mockReturnValue();
    for (const failure of [new InvalidTicketStatusError(), "texto", undefined]) {
      expect(toErrorResponse(failure, ROUTE).status).toBe(500);
    }
  });
});
