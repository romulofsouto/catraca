import { expect, type Browser, type Page } from "@playwright/test";
import { Client } from "pg";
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

/** Cancela pela página de gestão aberta e confirma no diálogo. */
export async function cancelEvent(page: Page) {
  await page.getByRole("button", { name: "Cancelar evento" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar evento" }).click();
  await page.locator(".aviso", { hasText: "Evento cancelado" }).waitFor();
}

/** Só para o que nenhuma tela ou rota mostra ou faz. */
export async function query<Row>(statement: string, values: unknown[]): Promise<Row[]> {
  const client = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(statement, values)).rows as Row[];
  } finally {
    await client.end();
  }
}

export type TicketRow = {
  id: string;
  code: string;
  channel: string;
  account_id: string | null;
  buyer_email: string | null;
  status: string;
  price_paid_cents: number;
};
/** Ingressos do evento, do mais antigo para o mais novo. */
export const ticketsOf = (eventId: string) =>
  query<TicketRow>("select * from tickets where event_id = $1 order by purchased_at", [eventId]);

/** Cookie de uma sessão aberta em outro navegador. */
export async function sessionOf(browser: Browser, account: { name: string; email: string }) {
  const context = await browser.newContext();
  await logIn(await context.newPage(), account);
  const [{ name, value }] = await context.cookies();
  await context.close();
  return `${name}=${value}`;
}

/** Guarda a requisição que o clique faria, sem deixá-la chegar ao servidor. */
export async function captureAction(page: Page, path: string, submit: () => Promise<void>) {
  const captured = Promise.withResolvers<{
    url: string;
    headers: Record<string, string>;
    data: Buffer;
  }>();
  await page.route(`**${path}`, async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    const { cookie, "content-length": length, ...headers } = await request.allHeaders();
    expect(cookie).toContain("catraca_session=");
    expect(length).not.toBe("0");
    captured.resolve({
      url: request.url(),
      headers: Object.fromEntries(
        Object.entries(headers).filter(([name]) => !name.startsWith(":")),
      ),
      data: request.postDataBuffer()!,
    });
    await route.abort();
  });
  await submit();
  const result = await captured.promise;
  await page.unroute(`**${path}`);
  return result;
}

/** Nenhuma rolagem horizontal, e todo controle inteiro dentro da tela, no estado atual da página. */
export async function expectNoOverflow(page: Page, width: number, label: string) {
  await page.setViewportSize({ width, height: 800 });
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, `${label} em ${width}px`).toBeLessThanOrEqual(client);

  const controls = page.locator("a, button, input:not([type=hidden]), .codigo-ingresso");
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  }
}

/** Abre a página nas duas larguras e confere cada uma. */
export async function expectFits(page: Page, path: string) {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    await expectNoOverflow(page, width, path);
  }
}
