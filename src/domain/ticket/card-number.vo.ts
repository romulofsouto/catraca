import { InvalidCardNumberError } from "./errors";

// Só algarismos de 0 a 9: outros sistemas de escrita e espaços ficam de fora.
const CARD_NUMBER = /^[0-9]{16}$/;
const HIDDEN = "[cartão oculto]";

/** Número do cartão. Nunca aparece em texto, JSON, log ou mensagem de erro. */
export class CardNumber {
  // Campo privado do JavaScript: `console.log` e `Object.keys` não o alcançam.
  readonly #digits: string;

  private constructor(digits: string) {
    this.#digits = digits;
  }

  /** Não limpa o valor: espaços e outros sinais são recusados. */
  static create(raw: string): CardNumber {
    if (!CARD_NUMBER.test(raw)) throw new InvalidCardNumberError();
    return new CardNumber(raw);
  }

  /** Única parte que o gateway usa. */
  get lastFour(): string {
    return this.#digits.slice(-4);
  }

  equals(other: CardNumber): boolean {
    return this.#digits === other.#digits;
  }

  toString(): string {
    return HIDDEN;
  }

  toJSON(): string {
    return HIDDEN;
  }
}
