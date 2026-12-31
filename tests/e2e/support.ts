import { randomUUID } from "node:crypto";
import { expect, type Browser, type Page } from "@playwright/test";
import { Client } from "pg";
import { SEED_PASSWORD } from "../fixtures/accounts";
import { newEventForm, type EventForm } from "../fixtures/events";
import { newPurchaseBody, partnerHeaders } from "../fixtures/partner";
import { CARDS } from "../fixtures/tickets";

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

export const checkInSection = (page: Page) => page.getByRole("region", { name: "Check-in" });

/** Valida o código na página de gestão aberta e espera a resposta, que é a única na tela. */
export async function checkIn(page: Page, code: string, message: string) {
  const section = checkInSection(page);
  await section.getByLabel("Código do ingresso").fill(code);
  await section.getByRole("button", { name: "Validar" }).click();
  await expect(section.locator(".checkin span")).toHaveText([message, code.trim().toUpperCase()]);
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
  checked_in_at: Date | null;
};
/** Ingressos do evento, do mais antigo para o mais novo. */
export const ticketsOf = (eventId: string) =>
  query<TicketRow>("select * from tickets where event_id = $1 order by purchased_at", [eventId]);

export async function ticketRow(id: string) {
  const [row] = await query<TicketRow>("select * from tickets where id = $1", [id]);
  return row;
}

export const expectTicketStatus = (id: string, status: string, timeout = 5_000) =>
  expect.poll(async () => (await ticketRow(id)).status, { timeout }).toBe(status);

/** Compra pela API de parceiros. */
export async function buyAsPartner(
  eventId: string,
  request: Page["request"],
  card = CARDS.approvedFast,
) {
  const response = await request.post(`/api/partner/events/${eventId}/purchases`, {
    headers: partnerHeaders(),
    data: newPurchaseBody(card),
  });
  expect(response.status()).toBe(202);
  return (await response.json()) as { ticketId: string; code: string };
}

export async function buyConfirmed(eventId: string, request: Page["request"]) {
  const ticket = await buyAsPartner(eventId, request);
  await expectTicketStatus(ticket.ticketId, "confirmed");
  return ticket;
}

/** Compra na página pública do evento; quem usa já entrou como participante. */
export async function buyOnShowcase(page: Page, eventId: string, card = CARDS.approvedFast) {
  await page.goto(`/eventos/${eventId}`);
  await page.getByLabel("Número do cartão").fill(card);
  await page.getByRole("button", { name: "Comprar", exact: true }).click();
  return page.locator(".codigo-ingresso").innerText();
}

/** Regra temporária no banco que recusa mudar os ingressos do evento. Devolve como desfazê-la. */
export async function refuseTicketUpdates(eventId: string) {
  const rule = `falha_${randomUUID().replaceAll("-", "")}`;
  await query(
    `create function ${rule}() returns trigger language plpgsql as
     $$ begin raise exception 'ingressos bloqueados'; end $$`,
    [],
  );
  const restore = () => query(`drop function ${rule}() cascade`, []);
  try {
    await query(
      `create trigger ${rule} before update on tickets for each row
       when (old.event_id = '${eventId}') execute function ${rule}()`,
      [],
    );
  } catch (error) {
    await restore();
    throw error;
  }
  return restore;
}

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

/** Textos visíveis de um trecho da página com contraste abaixo do limite da WCAG 2.2 AA. */
export async function lowContrastTexts(page: Page, selector: string) {
  return page.locator(selector).evaluate((root) => {
    type Color = [number, number, number, number];
    const parse = (value: string): Color => {
      const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number);
      return [r, g, b, a];
    };
    const over = (top: Color, bottom: Color, opacity = 1): Color => {
      const alpha = top[3] * opacity;
      const mix = (index: number) => top[index] * alpha + bottom[index] * (1 - alpha);
      return [mix(0), mix(1), mix(2), 1];
    };
    const luminance = (color: Color) => {
      const [r, g, b] = color.slice(0, 3).map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const backgroundOf = (element: Element | null): Color => {
      if (!element) return [255, 255, 255, 1];
      const color = parse(getComputedStyle(element).backgroundColor);
      return color[3] === 1 ? color : over(color, backgroundOf(element.parentElement));
    };

    let checked = 0;
    const low: string[] = [];
    for (const element of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
      const hasText = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (!(hasText || element instanceof HTMLInputElement) || !element.checkVisibility()) continue;
      const style = getComputedStyle(element);
      const background = backgroundOf(element);
      const text = over(parse(style.color), background, Number(style.opacity));
      const [light, dark] = [luminance(text), luminance(background)].sort((a, b) => b - a);
      const ratio = (light + 0.05) / (dark + 0.05);
      const size = parseFloat(style.fontSize);
      const large = size > 24 || (size > 18.66 && Number(style.fontWeight) >= 700);
      checked += 1;
      if (ratio < (large ? 3 : 4.5)) low.push(`${element.textContent}: ${ratio.toFixed(2)}`);
    }
    return { checked: checked > 0, low };
  });
}
