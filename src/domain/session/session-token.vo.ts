import { createHash, randomBytes } from "node:crypto";

const TOKEN_BYTES = 32;
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

/** Valor secreto que vai no cookie. O banco guarda somente `hash`. */
export class SessionToken {
  private constructor(readonly value: string) {}

  static generate(): SessionToken {
    return new SessionToken(randomBytes(TOKEN_BYTES).toString("base64url"));
  }

  /** Devolve `null` para um valor mal formado, que é tratado como visitante. */
  static parse(raw: string): SessionToken | null {
    return TOKEN_FORMAT.test(raw) ? new SessionToken(raw) : null;
  }

  get hash(): string {
    return createHash("sha256").update(this.value).digest("hex");
  }

  equals(other: SessionToken): boolean {
    return this.value === other.value;
  }

  toJSON(): never {
    throw new Error("Do not serialize a session token");
  }
}
