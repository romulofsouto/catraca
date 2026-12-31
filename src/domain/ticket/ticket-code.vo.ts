import { randomInt } from "node:crypto";
import { EmptyTicketCodeError } from "./errors";

const CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const LENGTH = 8;
// Conferido antes de trocar a caixa: "ß", por exemplo, viraria "SS".
const TYPED_CODE = /^[A-Za-z0-9]{8}$/;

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

  /**
   * Código como a pessoa o digita: espaços nas pontas e caixa não importam. Um
   * código mal formado vale como inexistente, e só o vazio é um erro.
   */
  static fromTyped(raw: string): TicketCode | null {
    const typed = raw.trim();
    if (typed === "") throw new EmptyTicketCodeError();
    return TYPED_CODE.test(typed) ? new TicketCode(typed.toUpperCase()) : null;
  }

  equals(other: TicketCode): boolean {
    return this.value === other.value;
  }
}
