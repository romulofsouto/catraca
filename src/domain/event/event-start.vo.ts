import { EventStartNotInFutureError } from "./errors";

export class EventStart {
  private constructor(readonly value: Date) {}

  /** Uma data inválida também é recusada: a comparação com ela é sempre falsa. */
  static create(raw: Date, now: Date): EventStart {
    if (!(raw.getTime() > now.getTime())) throw new EventStartNotInFutureError();
    return new EventStart(raw);
  }

  /** Não confere a data: um evento gravado passa a ser passado sem ser alterado. */
  static fromTrusted(value: Date): EventStart {
    return new EventStart(value);
  }

  equals(other: EventStart): boolean {
    return this.value.getTime() === other.value.getTime();
  }
}
