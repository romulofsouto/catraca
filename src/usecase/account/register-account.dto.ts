import type { AccountRoleName } from "@/src/domain/account/account-role.vo";

export type RegisterAccountInput = {
  name: string;
  email: string;
  password: string;
};

export type RegisterAccountOutput = {
  role: AccountRoleName;
  sessionToken: string;
};
