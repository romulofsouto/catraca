import { ConflictError, DomainError, UnauthenticatedError } from "@/src/domain/_shared/errors";

// As mensagens não repetem o valor recebido: erros podem ir para o log.

export class InvalidAccountNameError extends DomainError {
  readonly code = "INVALID_ACCOUNT_NAME";
  readonly status = 422;

  constructor() {
    super("Invalid account name");
  }
}

export class InvalidEmailError extends DomainError {
  readonly code = "INVALID_EMAIL";
  readonly status = 422;

  constructor() {
    super("Invalid email");
  }
}

export class InvalidPasswordError extends DomainError {
  readonly code = "INVALID_PASSWORD";
  readonly status = 422;

  constructor() {
    super("Invalid password length");
  }
}

export class InvalidAccountRoleError extends DomainError {
  readonly code = "INVALID_ACCOUNT_ROLE";
  readonly status = 422;

  constructor() {
    super("Invalid account role");
  }
}

/** Reúne todos os campos inválidos, para a tela mostrar os erros de uma só vez. */
export class InvalidRegistrationError extends DomainError {
  readonly code = "INVALID_REGISTRATION";
  readonly status = 422;

  constructor(readonly errors: readonly DomainError[]) {
    super("Invalid registration data");
  }
}

export class EmailAlreadyRegisteredError extends ConflictError {
  readonly code = "EMAIL_ALREADY_REGISTERED";
  readonly status = 409;

  constructor() {
    super("Email already registered");
  }
}

export class InvalidCredentialsError extends UnauthenticatedError {
  readonly code = "INVALID_CREDENTIALS";

  constructor() {
    super("Invalid credentials");
  }
}
