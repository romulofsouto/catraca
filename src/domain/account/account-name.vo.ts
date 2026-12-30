import { InvalidAccountNameError } from "./errors";

const MAX_LENGTH = 100;
const CONTROL_CHARACTER = /\p{Cc}/u;

export class AccountName {
  private constructor(readonly value: string) {}

  static create(raw: string): AccountName {
    const value = raw.trim();
    const length = [...value].length;
    if (length < 1 || length > MAX_LENGTH || CONTROL_CHARACTER.test(value)) {
      throw new InvalidAccountNameError();
    }
    return new AccountName(value);
  }

  static fromTrusted(value: string): AccountName {
    return new AccountName(value);
  }

  equals(other: AccountName): boolean {
    return this.value === other.value;
  }
}
