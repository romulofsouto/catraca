import { InvalidAccountRoleError } from "./errors";

export type AccountRoleName = "participant" | "organizer";

export class AccountRole {
  private constructor(readonly value: AccountRoleName) {}

  static participant(): AccountRole {
    return new AccountRole("participant");
  }

  static create(raw: string): AccountRole {
    if (raw !== "participant" && raw !== "organizer") throw new InvalidAccountRoleError();
    return new AccountRole(raw);
  }

  equals(other: AccountRole): boolean {
    return this.value === other.value;
  }
}
