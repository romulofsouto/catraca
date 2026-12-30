import {
  EmailAlreadyRegisteredError,
  InvalidAccountNameError,
  InvalidCredentialsError,
  InvalidEmailError,
  InvalidPasswordError,
  InvalidRegistrationError,
} from "@/src/domain/account/errors";

type FieldName = "name" | "email" | "password";

/** A senha nunca faz parte do estado devolvido. */
export type AccountFormState = {
  values: { name: string; email: string };
  fieldErrors: Partial<Record<FieldName, string>>;
  formError: string | null;
};

export const EMPTY_ACCOUNT_FORM: AccountFormState = {
  values: { name: "", email: "" },
  fieldErrors: {},
  formError: null,
};

function toFieldErrors(error: unknown): AccountFormState["fieldErrors"] | null {
  if (error instanceof InvalidAccountNameError) return { name: "Informe o nome" };
  if (error instanceof InvalidEmailError) return { email: "Informe um e-mail válido" };
  if (error instanceof InvalidPasswordError) {
    return { password: "A senha deve ter de 8 a 72 caracteres" };
  }
  if (error instanceof EmailAlreadyRegisteredError) {
    return { email: "Este e-mail já está cadastrado" };
  }
  if (error instanceof InvalidRegistrationError) {
    return Object.assign({}, ...error.errors.map(toFieldErrors));
  }
  return null;
}

/** Traduz os erros conhecidos do domínio; qualquer outro segue adiante. */
export function toAccountFormState(
  error: unknown,
  values: AccountFormState["values"],
): AccountFormState {
  if (error instanceof InvalidCredentialsError) {
    return { values, fieldErrors: {}, formError: "E-mail ou senha inválidos" };
  }
  const fieldErrors = toFieldErrors(error);
  if (!fieldErrors) throw error;
  return { values, fieldErrors, formError: null };
}
