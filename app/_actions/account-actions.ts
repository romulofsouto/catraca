"use server";

import { redirect } from "next/navigation";
import { toAccountFormState, type AccountFormState } from "@/app/_lib/account-form";
import { destinationAfterLogin } from "@/app/_lib/return-path";
import { readSessionToken, removeSessionCookie, writeSessionCookie } from "@/app/_lib/session";
import { getDependencies } from "@/src/main";

/** Campo ausente ou enviado como arquivo vale como vazio. */
function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function signUp(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const values = { name: readText(formData, "name"), email: readText(formData, "email") };
  const password = readText(formData, "password");

  let output;
  try {
    output = await getDependencies().registerAccount.execute({ ...values, password });
  } catch (error) {
    return toAccountFormState(error, values);
  }
  await writeSessionCookie(output.sessionToken);
  redirect(destinationAfterLogin(output.role, readText(formData, "voltar")));
}

export async function logIn(
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const email = readText(formData, "email");
  const password = readText(formData, "password");

  let output;
  try {
    output = await getDependencies().authenticateAccount.execute({ email, password });
  } catch (error) {
    return toAccountFormState(error, { name: "", email });
  }
  await writeSessionCookie(output.sessionToken);
  redirect(destinationAfterLogin(output.role, readText(formData, "voltar")));
}

export async function logOut(): Promise<void> {
  const sessionToken = await readSessionToken();
  if (sessionToken) await getDependencies().endSession.execute({ sessionToken });
  await removeSessionCookie();
  redirect("/");
}
