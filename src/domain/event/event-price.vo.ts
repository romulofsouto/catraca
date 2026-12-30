import { EventPriceTooLargeError, InvalidEventPriceError } from "./errors";

const MAX = 10_000_000;

/** Preço em centavos inteiros. */
export class EventPrice {
  private constructor(readonly value: number) {}

  static create(raw: number): EventPrice {
    if (raw > MAX) throw new EventPriceTooLargeError();
    if (!Number.isInteger(raw) || raw < 1) throw new InvalidEventPriceError();
    return new EventPrice(raw);
  }

  static fromTrusted(value: number): EventPrice {
    return new EventPrice(value);
  }

  equals(other: EventPrice): boolean {
    return this.value === other.value;
  }
}
