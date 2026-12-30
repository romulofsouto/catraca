import { EventCapacity } from "@/src/domain/event/event-capacity.vo";
import { EventLocation } from "@/src/domain/event/event-location.vo";
import { EventName } from "@/src/domain/event/event-name.vo";
import { EventPrice } from "@/src/domain/event/event-price.vo";
import { EventStart } from "@/src/domain/event/event-start.vo";
import type { EventDetails } from "@/src/domain/event/event.entity";
import { InvalidEventError } from "@/src/domain/event/errors";
import { errorCollector } from "@/src/usecase/_shared/collect-errors";

/** Número ilegível chega como `NaN` e data ilegível, como data inválida. */
export type EventDetailsInput = {
  name: string;
  startsAt: Date;
  location: string;
  capacity: number;
  priceCents: number;
};

/**
 * Regras comuns à criação e à edição. Lança `InvalidEventError` com todos os
 * campos inválidos, inclusive uma lotação menor que as vagas ocupadas.
 */
export function parseEventDetails(input: EventDetailsInput, occupiedSeats = 0): EventDetails {
  const { errors, collect } = errorCollector();
  const name = collect(() => EventName.create(input.name));
  const start = collect(() => EventStart.create(input.startsAt, new Date()));
  const location = collect(() => EventLocation.create(input.location));
  const capacity = collect(() => EventCapacity.create(input.capacity).ensureFits(occupiedSeats));
  const price = collect(() => EventPrice.create(input.priceCents));
  if (!name || !start || !location || !capacity || !price) throw new InvalidEventError(errors);
  return { name, start, location, capacity, price };
}
