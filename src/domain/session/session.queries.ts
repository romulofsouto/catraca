import type { AccountRoleName } from "@/src/domain/account/account-role.vo";

export type CurrentAccount = {
  id: string;
  name: string;
  role: AccountRoleName;
};

export interface SessionQueries {
  /** Conta da sessão que ainda vale em `now`, ou `null`. */
  findCurrentAccount(tokenHash: string, now: Date): Promise<CurrentAccount | null>;
}
