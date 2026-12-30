import { EventNameTooLongError, InvalidEventNameError } from "./errors";

const MAX_LENGTH = 120;
const CONTROL_CHARACTER = /\p{Cc}/u;

export class EventName {
  private constructor(readonly value: string) {}

  /** Conta pontos de código Unicode, depois de remover os espaços das pontas. */
  static create(raw: string): EventName {
    const value = raw.trim();
    if (!value || CONTROL_CHARACTER.test(value)) throw new InvalidEventNameError();
    if ([...value].length > MAX_LENGTH) throw new EventNameTooLongError();
    return new EventName(value);
  }

  static fromTrusted(value: string): EventName {
    return new EventName(value);
  }

  equals(other: EventName): boolean {
    return this.value === other.value;
  }
}
