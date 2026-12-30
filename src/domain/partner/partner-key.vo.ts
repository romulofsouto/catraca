import { createHash } from "node:crypto";

/** Chave recebida de um parceiro. Só o hash fica no objeto; o valor não é guardado. */
export class PartnerKey {
  // Campo privado do JavaScript: `console.log` e `JSON.stringify` não o alcançam.
  readonly #hash: string;

  private constructor(hash: string) {
    this.#hash = hash;
  }

  /** Devolve `null` para uma chave ausente ou vazia. */
  static parse(raw: string | null): PartnerKey | null {
    return raw ? new PartnerKey(createHash("sha256").update(raw).digest("hex")) : null;
  }

  get hash(): string {
    return this.#hash;
  }

  equals(other: PartnerKey): boolean {
    return this.#hash === other.#hash;
  }
}
