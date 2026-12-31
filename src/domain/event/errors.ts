import { ConflictError, DomainError, NotFoundError } from "@/src/domain/_shared/errors";

// As mensagens não repetem o valor recebido: erros podem ir para o log.

export class InvalidEventNameError extends DomainError {
  readonly code = "INVALID_EVENT_NAME";
  readonly status = 422;

  constructor() {
    super("Invalid event name");
  }
}

export class EventNameTooLongError extends DomainError {
  readonly code = "EVENT_NAME_TOO_LONG";
  readonly status = 422;

  constructor() {
    super("Event name is too long");
  }
}

export class InvalidEventLocationError extends DomainError {
  readonly code = "INVALID_EVENT_LOCATION";
  readonly status = 422;

  constructor() {
    super("Invalid event location");
  }
}

export class EventLocationTooLongError extends DomainError {
  readonly code = "EVENT_LOCATION_TOO_LONG";
  readonly status = 422;

  constructor() {
    super("Event location is too long");
  }
}

export class EventStartNotInFutureError extends DomainError {
  readonly code = "EVENT_START_NOT_IN_FUTURE";
  readonly status = 422;

  constructor() {
    super("Event start must be in the future");
  }
}

export class InvalidEventCapacityError extends DomainError {
  readonly code = "INVALID_EVENT_CAPACITY";
  readonly status = 422;

  constructor() {
    super("Invalid event capacity");
  }
}

export class EventCapacityTooLargeError extends DomainError {
  readonly code = "EVENT_CAPACITY_TOO_LARGE";
  readonly status = 422;

  constructor() {
    super("Event capacity is too large");
  }
}

/** A lotação pedida deixaria sem vaga quem já tem ingresso. */
export class EventCapacityBelowOccupiedError extends DomainError {
  readonly code = "EVENT_CAPACITY_BELOW_OCCUPIED";
  readonly status = 422;

  constructor(readonly occupiedSeats: number) {
    super("Event capacity is below the occupied seats");
  }
}

export class InvalidEventPriceError extends DomainError {
  readonly code = "INVALID_EVENT_PRICE";
  readonly status = 422;

  constructor() {
    super("Invalid event price");
  }
}

export class EventPriceTooLargeError extends DomainError {
  readonly code = "EVENT_PRICE_TOO_LARGE";
  readonly status = 422;

  constructor() {
    super("Event price is too large");
  }
}

export class InvalidEventStatusError extends DomainError {
  readonly code = "INVALID_EVENT_STATUS";
  readonly status = 422;

  constructor() {
    super("Invalid event status");
  }
}

/** Reúne todos os campos inválidos, para a tela mostrar os erros de uma só vez. */
export class InvalidEventError extends DomainError {
  readonly code = "INVALID_EVENT";
  readonly status = 422;

  constructor(readonly errors: readonly DomainError[]) {
    super("Invalid event data");
  }
}

/** Evento inexistente ou de outro organizador: quem recebe não distingue os dois casos. */
export class EventNotFoundError extends NotFoundError {
  readonly code = "EVENT_NOT_FOUND";
  readonly status = 404;

  constructor() {
    super("Event not found");
  }
}

/** Editar, publicar ou fazer check-in em um evento cancelado: o cancelamento não tem volta. */
export class EventCancelledError extends ConflictError {
  readonly code = "EVENT_CANCELLED";
  readonly status = 409;

  constructor() {
    super("Event is cancelled");
  }
}

export class EventAlreadyCancelledError extends ConflictError {
  readonly code = "EVENT_ALREADY_CANCELLED";
  readonly status = 409;

  constructor() {
    super("Event is already cancelled");
  }
}

/** Um rascunho não pode ser cancelado. */
export class EventNotPublishedError extends ConflictError {
  readonly code = "EVENT_NOT_PUBLISHED";
  readonly status = 409;

  constructor() {
    super("Only published events can be cancelled");
  }
}

/** O evento não está à venda: não existe, é rascunho ou foi cancelado. */
export class EventNotAvailableError extends NotFoundError {
  readonly code = "EVENT_NOT_AVAILABLE";
  readonly status = 404;

  constructor() {
    super("Event not available");
  }
}
