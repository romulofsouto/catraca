import { randomUUID } from "node:crypto";
import { InvalidIdError } from "@/src/domain/_shared/errors";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Base dos identificadores. Cada feature cria o seu tipo, por exemplo `AccountId`. */
export abstract class Id {
  protected constructor(readonly value: string) {}

  protected static newValue(): string {
    return randomUUID();
  }

  protected static parse(raw: string): string {
    const value = raw.toLowerCase();
    if (!UUID_V4.test(value)) throw new InvalidIdError();
    return value;
  }

  equals(other: Id): boolean {
    return this.constructor === other.constructor && this.value === other.value;
  }
}
