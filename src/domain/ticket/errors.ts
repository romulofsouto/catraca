import { ConflictError, DomainError, NotFoundError } from "@/src/domain/_shared/errors";

// As mensagens não repetem o valor recebido: erros podem ir para o log.

export class InvalidCardNumberError extends DomainError {
  readonly code = "INVALID_CARD_NUMBER";
  readonly status = 422;

  constructor() {
    super("Invalid card number");
  }
}

export class InvalidTicketStatusError extends DomainError {
  readonly code = "INVALID_TICKET_STATUS";
  readonly status = 422;

  constructor() {
    super("Invalid ticket status");
  }
}

export class InvalidTicketBuyerError extends DomainError {
  readonly code = "INVALID_TICKET_BUYER";
  readonly status = 422;

  constructor() {
    super("A ticket has either an account or an email as buyer");
  }
}

/** Todas as vagas do evento estão ocupadas. */
export class SoldOutError extends ConflictError {
  readonly code = "SOLD_OUT";
  readonly status = 409;

  constructor() {
    super("Event is sold out");
  }
}

export class TicketNotFoundError extends NotFoundError {
  readonly code = "TICKET_NOT_FOUND";
  readonly status = 404;

  constructor() {
    super("Ticket not found");
  }
}
