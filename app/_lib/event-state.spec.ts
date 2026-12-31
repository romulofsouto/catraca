import { describe, expect, it } from "vitest";
import {
  EventAlreadyCancelledError,
  EventCancelledError,
  EventNotFoundError,
  EventNotPublishedError,
} from "@/src/domain/event/errors";
import { newEventForm } from "@/tests/fixtures/events";
import { toEventFormState } from "./event-form";
import { toCancelEventState, toStateRefusal } from "./event-state";

describe("mensagens do estado do evento", () => {
  it.each([
    [new EventAlreadyCancelledError(), "Este evento já foi cancelado"],
    [new EventNotPublishedError(), "Só eventos publicados podem ser cancelados"],
    [new EventCancelledError(), "Evento cancelado não pode ser alterado"],
  ])("%s", (error, message) => {
    expect(error.status).toBe(409);
    expect(toStateRefusal(error)).toBe(message);
    expect(toCancelEventState(error)).toEqual({ cancelled: false, error: message, failed: false });
  });

  it("qualquer outro erro e uma falha, que permite tentar de novo", () => {
    for (const error of [new Error("banco fora do ar"), "texto", null]) {
      expect(toStateRefusal(error)).toBeNull();
      expect(toCancelEventState(error)).toEqual({
        cancelled: false,
        error: "Não foi possível cancelar o evento. Tente novamente",
        failed: true,
      });
    }
    expect(toStateRefusal(new EventNotFoundError())).toBeNull();
  });

  it("a edicao de um evento cancelado leva a recusa, sem erro de campo", () => {
    const values = newEventForm();
    expect(toEventFormState(new EventCancelledError(), values)).toEqual({
      values,
      fieldErrors: {},
      saved: false,
      refusal: "Evento cancelado não pode ser alterado",
    });
  });
});
