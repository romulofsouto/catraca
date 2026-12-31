import { EventCancelledError } from "@/src/domain/event/errors";
import {
  EmptyTicketCodeError,
  TicketAlreadyCheckedInError,
  TicketNotConfirmedError,
  TicketNotFoundError,
} from "@/src/domain/ticket/errors";

export type CheckInState = {
  /** Uma das cinco respostas da regra R10, com o código conferido. */
  answer: { admitted: boolean; message: string; code: string } | null;
  fieldError: string | null;
  /** Nada foi decidido, e a pessoa pode tentar de novo. */
  failure: string | null;
  /** O que volta para o campo: só uma falha mantém o código. */
  typedCode: string;
};

export const NOT_CHECKED: CheckInState = {
  answer: null,
  fieldError: null,
  failure: null,
  typedCode: "",
};

function toAnswer(admitted: boolean, message: string, typedCode: string): CheckInState {
  const code = typedCode.trim().toUpperCase();
  return { ...NOT_CHECKED, answer: { admitted, message, code } };
}

export function toAdmittedState(typedCode: string): CheckInState {
  return toAnswer(true, "Entrada liberada", typedCode);
}

function toRefusal(error: unknown): string | null {
  if (error instanceof TicketNotFoundError) return "Ingresso inválido para este evento";
  if (error instanceof EventCancelledError) return "Evento cancelado";
  if (error instanceof TicketNotConfirmedError) return "Ingresso não confirmado";
  if (error instanceof TicketAlreadyCheckedInError) return "Ingresso já utilizado";
  return null;
}

/** Trate antes os erros de acesso: aqui, todo erro desconhecido é uma falha do check-in. */
export function toRefusedState(error: unknown, typedCode: string): CheckInState {
  if (error instanceof EmptyTicketCodeError) {
    return { ...NOT_CHECKED, fieldError: "Informe o código do ingresso" };
  }
  const refusal = toRefusal(error);
  if (refusal) return toAnswer(false, refusal, typedCode);
  return {
    ...NOT_CHECKED,
    failure: "Não foi possível validar o ingresso. Tente novamente",
    typedCode,
  };
}
