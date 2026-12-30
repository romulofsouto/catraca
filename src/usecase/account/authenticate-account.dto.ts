import type { AccountRoleName } from "@/src/domain/account/account-role.vo";

export type AuthenticateAccountInput = {
  email: string;
  password: string;
};

export type AuthenticateAccountOutput = {
  role: AccountRoleName;
  sessionToken: string;
};
