import {
  EventCapacityBelowOccupiedError,
  EventCapacityTooLargeError,
  InvalidEventCapacityError,
} from "./errors";

const MAX = 100_000;

/** Total de vagas do evento. */
export class EventCapacity {
  private constructor(readonly value: number) {}

  static create(raw: number): EventCapacity {
    if (raw > MAX) throw new EventCapacityTooLargeError();
    if (!Number.isInteger(raw) || raw < 1) throw new InvalidEventCapacityError();
    return new EventCapacity(raw);
  }

  static fromTrusted(value: number): EventCapacity {
    return new EventCapacity(value);
  }

  /** Confere se cabem as vagas já ocupadas e devolve a própria lotação. */
  ensureFits(occupiedSeats: number): EventCapacity {
    if (this.value < occupiedSeats) throw new EventCapacityBelowOccupiedError(occupiedSeats);
    return this;
  }

  equals(other: EventCapacity): boolean {
    return this.value === other.value;
  }
}
