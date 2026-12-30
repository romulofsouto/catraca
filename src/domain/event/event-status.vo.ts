import { InvalidEventStatusError } from "./errors";

const NAMES = ["draft", "published", "cancelled"] as const;

export type EventStatusName = (typeof NAMES)[number];

export class EventStatus {
  private constructor(readonly value: EventStatusName) {}

  static draft(): EventStatus {
    return new EventStatus("draft");
  }

  static published(): EventStatus {
    return new EventStatus("published");
  }

  static cancelled(): EventStatus {
    return new EventStatus("cancelled");
  }

  static create(raw: string): EventStatus {
    const name = NAMES.find((item) => item === raw);
    if (!name) throw new InvalidEventStatusError();
    return new EventStatus(name);
  }

  equals(other: EventStatus): boolean {
    return this.value === other.value;
  }
}
