import { randomUUID } from "node:crypto";

/** Dados válidos para os casos de uso, com um nome que nenhum outro teste usa. */
export function newEventDetails() {
  return {
    name: `Noite de Choro ${randomUUID()}`,
    startsAt: new Date("2030-06-16T00:00:00Z"),
    location: "Bar do Zeca",
    capacity: 100,
    priceCents: 10_000,
  };
}

/** Os mesmos dados como a pessoa digita no formulário. */
export function newEventForm() {
  return {
    name: newEventDetails().name,
    startsAt: "2030-06-15T21:00",
    location: "Bar do Zeca",
    capacity: "100",
    price: "100,00",
  };
}

export type EventForm = ReturnType<typeof newEventForm>;
