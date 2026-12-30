import { InvalidEmailError } from "@/src/domain/account/errors";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import { InvalidPartnerKeyError } from "@/src/domain/partner/errors";
import { InvalidCardNumberError, SoldOutError, TicketNotFoundError } from "@/src/domain/ticket/errors";

/** Corpo ilegível ou fora do formato. Não guarda nada do que foi recebido. */
export class InvalidRequestBodyError extends Error {
  constructor() {
    super("Invalid request body");
  }
}

// Contrato fixo de `desafio.md`: não mude os status nem os códigos.
const REFUSALS = [
  { type: InvalidPartnerKeyError, status: 401, error: "unauthorized" },
  { type: InvalidRequestBodyError, status: 422, error: "invalid_request" },
  { type: InvalidCardNumberError, status: 422, error: "invalid_request" },
  { type: InvalidEmailError, status: 422, error: "invalid_request" },
  { type: EventNotAvailableError, status: 404, error: "event_not_available" },
  { type: SoldOutError, status: 409, error: "sold_out" },
  { type: TicketNotFoundError, status: 404, error: "ticket_not_found" },
];

export function partnerJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Classe e código do erro, sem a mensagem: a do Drizzle e a do PostgreSQL podem
 * trazer os parâmetros da consulta, como o e-mail do comprador. Usa `name` porque o
 * build de produção encurta o nome das classes do projeto; nelas, o código identifica o erro.
 */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return "erro desconhecido";
  const { code } = (error.cause instanceof Error ? error.cause : error) as { code?: unknown };
  const suffix = typeof code === "string" ? ` (${code})` : "";
  return `${error.name}${suffix}`;
}

/** `route` é o endereço como está no código, sem os valores da requisição. */
export function toErrorResponse(error: unknown, route: string): Response {
  const refusal = REFUSALS.find(({ type }) => error instanceof type);
  if (refusal) return partnerJson({ error: refusal.error }, refusal.status);

  console.error(`Falha na API de parceiros em ${route}: ${describe(error)}`);
  return partnerJson({ error: "internal_error" }, 500);
}

export type PurchaseBody = { buyerEmail: string; cardNumber: string };

/** Confere só o formato; o cartão e o e-mail são conferidos pela compra. */
export async function readPurchaseBody(request: Request): Promise<PurchaseBody> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    // A mensagem original pode repetir parte do corpo, inclusive o cartão.
    throw new InvalidRequestBodyError();
  }
  const { buyerEmail, cardNumber } = (body ?? {}) as Partial<Record<keyof PurchaseBody, unknown>>;
  // Um número com 16 algarismos passaria pela regra do cartão, que compara texto.
  if (typeof buyerEmail !== "string" || typeof cardNumber !== "string") {
    throw new InvalidRequestBodyError();
  }
  return { buyerEmail, cardNumber };
}
