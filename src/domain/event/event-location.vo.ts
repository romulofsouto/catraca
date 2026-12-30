import { EventLocationTooLongError, InvalidEventLocationError } from "./errors";

const MAX_LENGTH = 160;
const CONTROL_CHARACTER = /\p{Cc}/u;

export class EventLocation {
  private constructor(readonly value: string) {}

  /** Conta pontos de código Unicode, depois de remover os espaços das pontas. */
  static create(raw: string): EventLocation {
    const value = raw.trim();
    if (!value || CONTROL_CHARACTER.test(value)) throw new InvalidEventLocationError();
    if ([...value].length > MAX_LENGTH) throw new EventLocationTooLongError();
    return new EventLocation(value);
  }

  static fromTrusted(value: string): EventLocation {
    return new EventLocation(value);
  }

  equals(other: EventLocation): boolean {
    return this.value === other.value;
  }
}
