import { describe, expect, it } from "vitest";
import { EventNotFoundError } from "@/src/domain/event/errors";
import { parseEventDetails } from "@/src/usecase/event/event-details";
import { newEventDetails, newEventForm, type EventForm } from "@/tests/fixtures/events";
import { readEventForm, toEventDetails, toEventFormState, toEventFormValues } from "./event-form";

/** Faz o caminho do formulário: texto, regras do domínio e mensagens. */
function submit(changes: Partial<EventForm>, occupiedSeats = 0) {
  const values = { ...newEventForm(), ...changes };
  try {
    parseEventDetails(toEventDetails(values), occupiedSeats);
  } catch (error) {
    return toEventFormState(error, values);
  }
  return null;
}

describe("mensagens de cada campo", () => {
  it.each<[keyof EventForm, string, string]>([
    ["name", " ", "Informe o nome"],
    ["name", "a\u0000", "Informe o nome"],
    ["name", "a".repeat(121), "O nome deve ter no máximo 120 caracteres"],
    ["startsAt", "", "A data de início precisa estar no futuro"],
    ["startsAt", "2020-01-10T21:00", "A data de início precisa estar no futuro"],
    ["startsAt", "2030-02-30T21:00", "A data de início precisa estar no futuro"],
    ["location", " ", "Informe o local"],
    ["location", "a".repeat(161), "O local deve ter no máximo 160 caracteres"],
    ["capacity", "", "A lotação deve ser um número inteiro maior ou igual a 1"],
    ["capacity", "0", "A lotação deve ser um número inteiro maior ou igual a 1"],
    ["capacity", "1,5", "A lotação deve ser um número inteiro maior ou igual a 1"],
    ["capacity", "100.000", "A lotação deve ser um número inteiro maior ou igual a 1"],
    ["capacity", "1e3", "A lotação deve ser um número inteiro maior ou igual a 1"],
    ["capacity", "100001", "A lotação deve ser de no máximo 100.000"],
    ["capacity", "9".repeat(400), "A lotação deve ser de no máximo 100.000"],
    ["price", "", "O preço deve ser maior que zero"],
    ["price", "0,00", "O preço deve ser maior que zero"],
    ["price", "-10", "O preço deve ser maior que zero"],
    ["price", "abc", "O preço deve ser maior que zero"],
    ["price", "100000,01", "O preço deve ser de no máximo R$ 100.000,00"],
  ])("%s %j", (field, typed, message) => {
    const state = submit({ [field]: typed });
    expect(state?.fieldErrors).toEqual({ [field]: message });
    expect(state?.values[field]).toBe(typed);
    expect(state?.saved).toBe(false);
  });

  it("mostra todos os campos invalidos juntos", () => {
    const state = submit({ name: "", startsAt: "", location: "", capacity: "", price: "" });
    expect(Object.keys(state?.fieldErrors ?? {})).toEqual([
      "name",
      "startsAt",
      "location",
      "capacity",
      "price",
    ]);
  });

  it("lotacao abaixo das vagas ocupadas mostra o numero, junto com os outros campos", () => {
    const state = submit({ capacity: "36", price: "0" }, 37);
    expect(state?.fieldErrors).toEqual({
      capacity: "A lotação não pode ser menor que as vagas ocupadas (37)",
      price: "O preço deve ser maior que zero",
    });
    expect(state?.values.capacity).toBe("36");
    expect(submit({ capacity: "37" }, 37)).toBeNull();
  });

  it("outros erros seguem adiante", () => {
    const error = new EventNotFoundError();
    expect(() => toEventFormState(error, newEventForm())).toThrow(error);
  });
});

describe("valores", () => {
  it("le o formulario e devolve o evento gravado como texto", () => {
    const form = newEventForm();
    const formData = new FormData();
    for (const [name, value] of Object.entries(form)) formData.set(name, value);
    formData.set("status", "published");

    expect(readEventForm(formData)).toEqual(form);
    expect(toEventDetails(form)).toEqual({ ...newEventDetails(), name: form.name });
    expect(toEventFormValues(toEventDetails(form))).toEqual(form);
  });

  it("campo ausente vale como vazio", () => {
    expect(readEventForm(new FormData()).name).toBe("");
  });
});
