import { InvalidPasswordError } from "./errors";

const MIN_LENGTH = 8;
const MAX_LENGTH = 72;

/** Senha digitada. Existe só até virar hash e não pode ser serializada. */
export class PlainPassword {
  private constructor(readonly value: string) {}

  /** Conta pontos de código Unicode e não remove espaços. */
  static create(raw: string): PlainPassword {
    const length = [...raw].length;
    if (length < MIN_LENGTH || length > MAX_LENGTH) throw new InvalidPasswordError();
    return new PlainPassword(raw);
  }

  equals(other: PlainPassword): boolean {
    return this.value === other.value;
  }

  toJSON(): never {
    throw new Error("Do not serialize a password");
  }
}
