import { describe, expect, it } from "vitest";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import { InvalidCardNumberError, SoldOutError } from "@/src/domain/ticket/errors";
import { readCardNumber, toPurchaseFormState } from "./purchase-form";

function form(cardNumber?: string) {
  const formData = new FormData();
  if (cardNumber !== undefined) formData.set("cardNumber", cardNumber);
  return formData;
}

describe("readCardNumber", () => {
  it.each([
    ["4000 0000 0000 0001", "4000000000000001"],
    [" 4000\u00a00000\t00000001 ", "4000000000000001"],
    ["4000-0000-0000-0001", "4000-0000-0000-0001"],
    ["", ""],
  ])("remove so os espacos: %j", (typed, expected) => {
    expect(readCardNumber(form(typed))).toBe(expected);
  });

  it("campo ausente vale como vazio", () => {
    expect(readCardNumber(form())).toBe("");
  });
});

describe("toPurchaseFormState", () => {
  it("traduz cartao recusado e evento esgotado", () => {
    expect(toPurchaseFormState(new InvalidCardNumberError())).toEqual({
      ticket: null,
      fieldError: "O número do cartão deve ter 16 dígitos",
      soldOut: false,
    });
    expect(toPurchaseFormState(new SoldOutError())).toEqual({
      ticket: null,
      fieldError: null,
      soldOut: true,
    });
  });

  it("outros erros seguem adiante", () => {
    const error = new EventNotAvailableError();
    expect(() => toPurchaseFormState(error)).toThrow(error);
  });
});
