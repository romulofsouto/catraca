export abstract class AppError extends Error {
  abstract readonly code: string;
  abstract readonly status: number;

  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
  }
}

/** Violação de uma regra do domínio. */
export abstract class DomainError extends AppError {}
/** Recurso que não existe. */
export abstract class NotFoundError extends AppError {}
/** Conflito com o estado atual. */
export abstract class ConflictError extends AppError {}

export class UnauthenticatedError extends AppError {
  readonly code: string = "UNAUTHENTICATED";
  readonly status = 401;

  constructor(message = "Authentication required") {
    super(message);
  }
}

export class ForbiddenError extends AppError {
  readonly code = "FORBIDDEN";
  readonly status = 403;

  constructor(message = "Forbidden") {
    super(message);
  }
}

export class InvalidIdError extends DomainError {
  readonly code = "INVALID_ID";
  readonly status = 422;

  constructor() {
    super("Invalid id");
  }
}
