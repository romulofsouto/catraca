import { randomInt } from "node:crypto";

const CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const LENGTH = 8;

/** Código de entrada, sorteado de uma fonte criptográfica. O banco garante que não se repete. */
export class TicketCode {
  private constructor(readonly value: string) {}

  static generate(): TicketCode {
    const characters = Array.from({ length: LENGTH }, () => CHARACTERS[randomInt(CHARACTERS.length)]);
    return new TicketCode(characters.join(""));
  }

  static fromTrusted(value: string): TicketCode {
    return new TicketCode(value);
  }

  equals(other: TicketCode): boolean {
    return this.value === other.value;
  }
}
