import type { Page } from "@playwright/test";
import { SEED_PASSWORD } from "../fixtures/accounts";

export async function fillLogin(page: Page, email: string, password = SEED_PASSWORD) {
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("main").getByRole("button", { name: "Entrar" }).click();
}

/** Entra pela tela e espera o cabeçalho mostrar o nome da conta. */
export async function logIn(page: Page, account: { name: string; email: string }) {
  await page.goto("/entrar");
  await fillLogin(page, account.email);
  await page.getByRole("banner").getByText(account.name).waitFor();
}

export async function fillSignUp(
  page: Page,
  fields: { name: string; email: string; password: string },
) {
  await page.getByLabel("Nome").fill(fields.name);
  await page.getByLabel("E-mail").fill(fields.email);
  await page.getByLabel("Senha").fill(fields.password);
  await page.getByRole("main").getByRole("button", { name: "Criar conta" }).click();
}
