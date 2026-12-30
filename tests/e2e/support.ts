import { expect, type Page } from "@playwright/test";
import { SEED_PASSWORD } from "../fixtures/accounts";
import { newEventForm, type EventForm } from "../fixtures/events";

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

/** Rótulo de cada campo do formulário de evento. */
export const EVENT_LABELS: Record<keyof EventForm, string> = {
  name: "Nome",
  startsAt: "Início",
  location: "Local",
  capacity: "Lotação",
  price: "Preço (R$)",
};

export async function fillEvent(page: Page, fields: Partial<EventForm>) {
  for (const [field, value] of Object.entries(fields)) {
    await page.getByLabel(EVENT_LABELS[field as keyof EventForm]).fill(value);
  }
}

/** Cria um rascunho pela tela; quem usa já entrou como organizador. */
export async function createEvent(page: Page, changes: Partial<EventForm> = {}) {
  const form = { ...newEventForm(), ...changes };
  await page.goto("/organizador/eventos/novo");
  await fillEvent(page, form);
  await page.getByRole("button", { name: "Criar evento" }).click();
  await page.waitForURL(/\/organizador\/eventos\/[0-9a-f-]{36}$/);
  const path = new URL(page.url()).pathname;
  return { ...form, path, id: path.split("/").at(-1)! };
}

export async function publishEvent(page: Page) {
  await page.getByRole("button", { name: "Publicar" }).click();
  await page.getByText("Evento publicado").waitFor();
}

/** Nenhuma rolagem horizontal, e todo controle inteiro dentro da tela. */
export async function expectFits(page: Page, path: string) {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(scroll, `${path} em ${width}px`).toBeLessThanOrEqual(client);

    for (const control of await page.locator("a, button, input:not([type=hidden])").all()) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
  }
}
