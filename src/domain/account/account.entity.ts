import { AccountId } from "./account-id.vo";
import { AccountName } from "./account-name.vo";
import { AccountRole, type AccountRoleName } from "./account-role.vo";
import { Email } from "./email.vo";

export class Account {
  private constructor(
    private readonly _id: AccountId,
    private readonly _name: AccountName,
    private readonly _email: Email,
    private readonly _passwordHash: string,
    private readonly _role: AccountRole,
    private readonly _createdAt: Date,
  ) {}

  /** O cadastro sempre cria um participante; organizadores vêm da seed. */
  static create(props: { name: AccountName; email: Email; passwordHash: string }): Account {
    return new Account(
      AccountId.generate(),
      props.name,
      props.email,
      props.passwordHash,
      AccountRole.participant(),
      new Date(),
    );
  }

  static restore(props: {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    role: string;
    createdAt: Date;
  }): Account {
    return new Account(
      AccountId.from(props.id),
      AccountName.fromTrusted(props.name),
      Email.fromTrusted(props.email),
      props.passwordHash,
      AccountRole.create(props.role),
      props.createdAt,
    );
  }

  get id(): string {
    return this._id.value;
  }

  get name(): string {
    return this._name.value;
  }

  get email(): string {
    return this._email.value;
  }

  get passwordHash(): string {
    return this._passwordHash;
  }

  get role(): AccountRoleName {
    return this._role.value;
  }

  get createdAt(): Date {
    return this._createdAt;
  }

  toJSON(): never {
    throw new Error("Do not serialize an entity. Use the use case DTO.");
  }
}
