import {
  EventCapacityBelowOccupiedError,
  EventCapacityTooLargeError,
  EventLocationTooLongError,
  EventNameTooLongError,
  EventPriceTooLargeError,
  EventStartNotInFutureError,
  InvalidEventCapacityError,
  InvalidEventError,
  InvalidEventLocationError,
  InvalidEventNameError,
  InvalidEventPriceError,
} from "@/src/domain/event/errors";
import type { EventDetailsInput } from "@/src/usecase/event/event-details";
import { parseLocalDateTime, toLocalDateTime } from "./date-time";
import { toStateRefusal } from "./event-state";
import { readText } from "./form-data";
import { parsePrice, toPriceText } from "./money";

type FieldName = "name" | "startsAt" | "location" | "capacity" | "price";

/** Texto de cada campo, como a pessoa digitou. */
export type EventFormValues = Record<FieldName, string>;

export type EventFormState = {
  values: EventFormValues;
  fieldErrors: Partial<EventFormValues>;
  saved: boolean;
  /** O evento foi cancelado e não aceita mais edição. */
  refusal: string | null;
};

export const EMPTY_EVENT_VALUES: EventFormValues = {
  name: "",
  startsAt: "",
  location: "",
  capacity: "",
  price: "",
};

export function readEventForm(formData: FormData): EventFormValues {
  return {
    name: readText(formData, "name"),
    startsAt: readText(formData, "startsAt"),
    location: readText(formData, "location"),
    capacity: readText(formData, "capacity"),
    price: readText(formData, "price"),
  };
}

/** O que não puder ser lido vira um valor inválido, e o domínio confere todos os campos juntos. */
export function toEventDetails(values: EventFormValues): EventDetailsInput {
  const capacity = values.capacity.trim();
  return {
    name: values.name,
    startsAt: parseLocalDateTime(values.startsAt),
    location: values.location,
    capacity: /^\d+$/.test(capacity) ? Number(capacity) : Number.NaN,
    priceCents: parsePrice(values.price),
  };
}

export function toEventFormValues(details: EventDetailsInput): EventFormValues {
  return {
    name: details.name,
    startsAt: toLocalDateTime(details.startsAt),
    location: details.location,
    capacity: String(details.capacity),
    price: toPriceText(details.priceCents),
  };
}

function toFieldErrors(error: unknown): EventFormState["fieldErrors"] | null {
  if (error instanceof InvalidEventNameError) return { name: "Informe o nome" };
  if (error instanceof EventNameTooLongError) {
    return { name: "O nome deve ter no máximo 120 caracteres" };
  }
  if (error instanceof EventStartNotInFutureError) {
    return { startsAt: "A data de início precisa estar no futuro" };
  }
  if (error instanceof InvalidEventLocationError) return { location: "Informe o local" };
  if (error instanceof EventLocationTooLongError) {
    return { location: "O local deve ter no máximo 160 caracteres" };
  }
  if (error instanceof InvalidEventCapacityError) {
    return { capacity: "A lotação deve ser um número inteiro maior ou igual a 1" };
  }
  if (error instanceof EventCapacityTooLargeError) {
    return { capacity: "A lotação deve ser de no máximo 100.000" };
  }
  if (error instanceof EventCapacityBelowOccupiedError) {
    return {
      capacity: `A lotação não pode ser menor que as vagas ocupadas (${error.occupiedSeats})`,
    };
  }
  if (error instanceof InvalidEventPriceError) return { price: "O preço deve ser maior que zero" };
  if (error instanceof EventPriceTooLargeError) {
    return { price: "O preço deve ser de no máximo R$ 100.000,00" };
  }
  if (error instanceof InvalidEventError) {
    return Object.assign({}, ...error.errors.map(toFieldErrors));
  }
  return null;
}

/** Traduz a recusa de um evento cancelado e os erros de campo; qualquer outro segue adiante. */
export function toEventFormState(error: unknown, values: EventFormValues): EventFormState {
  const refusal = toStateRefusal(error);
  if (refusal) return { values, fieldErrors: {}, saved: false, refusal };
  const fieldErrors = toFieldErrors(error);
  if (!fieldErrors) throw error;
  return { values, fieldErrors, saved: false, refusal: null };
}
