import { AccountId } from "@/src/domain/account/account-id.vo";
import { SessionId } from "./session-id.vo";
import { SessionToken } from "./session-token.vo";

export const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;

export class Session {
  private constructor(
    private readonly _id: SessionId,
    private readonly _accountId: AccountId,
    private readonly _tokenHash: string,
    private readonly _expiresAt: Date,
    private readonly _createdAt: Date,
  ) {}

  /** O token só existe neste retorno; a sessão guarda apenas o hash. */
  static create(accountId: string, now = new Date()): { session: Session; token: SessionToken } {
    const token = SessionToken.generate();
    const session = new Session(
      SessionId.generate(),
      AccountId.from(accountId),
      token.hash,
      new Date(now.getTime() + SESSION_DURATION_SECONDS * 1000),
      now,
    );
    return { session, token };
  }

  static restore(props: {
    id: string;
    accountId: string;
    tokenHash: string;
    expiresAt: Date;
    createdAt: Date;
  }): Session {
    return new Session(
      SessionId.from(props.id),
      AccountId.from(props.accountId),
      props.tokenHash,
      props.expiresAt,
      props.createdAt,
    );
  }

  isExpired(now = new Date()): boolean {
    return this._expiresAt.getTime() <= now.getTime();
  }

  get id(): string {
    return this._id.value;
  }

  get accountId(): string {
    return this._accountId.value;
  }

  get tokenHash(): string {
    return this._tokenHash;
  }

  get expiresAt(): Date {
    return this._expiresAt;
  }

  get createdAt(): Date {
    return this._createdAt;
  }

  toJSON(): never {
    throw new Error("Do not serialize an entity. Use the use case DTO.");
  }
}
