import {
  EventAlreadyCancelledError,
  EventCancelledError,
  EventNotPublishedError,
} from "@/src/domain/event/errors";

export type PublishEventState = { published: boolean; error: string | null };

export const NOT_PUBLISHED: PublishEventState = { published: false, error: null };

export type CancelEventState = {
  cancelled: boolean;
  error: string | null;
  /** O erro é uma falha, e a pessoa pode tentar de novo; nos outros, o estado do evento recusa. */
  failed: boolean;
};

export const NOT_CANCELLED: CancelEventState = { cancelled: false, error: null, failed: false };

/** Mensagem da recusa causada pelo estado do evento, ou `null` para qualquer outro erro. */
export function toStateRefusal(error: unknown): string | null {
  if (error instanceof EventCancelledError) return "Evento cancelado não pode ser alterado";
  if (error instanceof EventAlreadyCancelledError) return "Este evento já foi cancelado";
  if (error instanceof EventNotPublishedError) return "Só eventos publicados podem ser cancelados";
  return null;
}

/** Trate antes os erros de acesso: aqui, todo erro desconhecido é uma falha do cancelamento. */
export function toCancelEventState(error: unknown): CancelEventState {
  const refusal = toStateRefusal(error);
  if (refusal) return { ...NOT_CANCELLED, error: refusal };
  return {
    ...NOT_CANCELLED,
    error: "Não foi possível cancelar o evento. Tente novamente",
    failed: true,
  };
}
