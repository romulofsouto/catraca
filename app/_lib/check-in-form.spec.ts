import { describe, expect, it } from "vitest";
import { EventCancelledError } from "@/src/domain/event/errors";
import {
  EmptyTicketCodeError,
  TicketAlreadyCheckedInError,
  TicketNotConfirmedError,
  TicketNotFoundError,
} from "@/src/domain/ticket/errors";
import { toAdmittedState, toRefusedState } from "./check-in-form";

const TYPED = " k7q2m9xa ";
const CODE = "K7Q2M9XA";

describe("mensagens do check-in", () => {
  it("a entrada liberada mostra o codigo conferido e limpa o campo", () => {
    expect(toAdmittedState(TYPED)).toEqual({
      answer: { admitted: true, message: "Entrada liberada", code: CODE },
      fieldError: null,
      failure: null,
      typedCode: "",
    });
  });

  it.each([
    [new TicketNotFoundError(), 404, "Ingresso inválido para este evento"],
    [new EventCancelledError(), 409, "Evento cancelado"],
    [new TicketNotConfirmedError(), 409, "Ingresso não confirmado"],
    [new TicketAlreadyCheckedInError(), 409, "Ingresso já utilizado"],
  ])("%s", (error, status, message) => {
    expect(error.status).toBe(status);
    expect(toRefusedState(error, TYPED)).toEqual({
      answer: { admitted: false, message, code: CODE },
      fieldError: null,
      failure: null,
      typedCode: "",
    });
  });

  it("codigo vazio e erro do campo, sem resposta", () => {
    const error = new EmptyTicketCodeError();
    expect(error.status).toBe(422);
    expect(toRefusedState(error, "  ")).toEqual({
      answer: null,
      fieldError: "Informe o código do ingresso",
      failure: null,
      typedCode: "",
    });
  });

  it("qualquer outro erro e uma falha, que mantem o codigo", () => {
    for (const error of [new Error("banco fora do ar"), "texto", null]) {
      expect(toRefusedState(error, CODE)).toEqual({
        answer: null,
        fieldError: null,
        failure: "Não foi possível validar o ingresso. Tente novamente",
        typedCode: CODE,
      });
    }
  });
});
