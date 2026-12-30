import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { newEmail, ORGANIZER_A, PARTICIPANT, SEED_PASSWORD } from "../fixtures/accounts";
import { newEventForm, type EventForm } from "../fixtures/events";
import { CARDS } from "../fixtures/tickets";
import {
  captureAction,
  createEvent,
  expectFits,
  expectNoOverflow,
  fillEvent,
  fillLogin,
  fillSignUp,
  logIn,
  publishEvent,
  sessionOf,
} from "./support";

const SOLD_OUT = "Ingressos esgotados";
const REGISTERED = "Compra registrada. O pagamento está em análise.";
const CARD_ERROR = "O número do cartão deve ter 16 dígitos";
const CODE = /^[A-Z0-9]{8}$/;

const cardField = (page: Page) => page.getByLabel("Número do cartão");
const buyButton = (page: Page) => page.getByRole("button", { name: "Comprar", exact: true });
const soldOutMessage = (page: Page) => page.locator(".aviso", { hasText: SOLD_OUT });
const showcaseCard = (page: Page, name: string) =>
  page.getByRole("main").getByRole("link").filter({ hasText: name });

/** Página de outra pessoa, em um navegador separado. */
async function pageOf(browser: Browser, account: { name: string; email: string }) {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, account);
  return page;
}

/** Evento publicado pela organizadora, em outro navegador. */
async function publishedEvent(browser: Browser, changes: Partial<EventForm> = {}) {
  const organizer = await pageOf(browser, ORGANIZER_A);
  const event = await createEvent(organizer, changes);
  await publishEvent(organizer);
  return { ...event, organizer, publicPath: `/eventos/${event.id}` };
}

async function buy(page: Page, card = CARDS.approvedFast): Promise<string> {
  await cardField(page).fill(card);
  await buyButton(page).click();
  await expect(page.getByRole("status")).toHaveText(REGISTERED);
  const code = await page.locator(".codigo-ingresso").innerText();
  expect(code).toMatch(CODE);
  return code;
}

const buyAnother = (page: Page) =>
  page.getByRole("button", { name: "Comprar outro ingresso" }).click();

test.describe("comprar", () => {
  test("mostra o ingresso pendente e permite comprar outro", async ({ page, browser }) => {
    const event = await publishedEvent(browser);
    await logIn(page, PARTICIPANT);
    await page.goto("/");
    await showcaseCard(page, event.name).click();
    await expect(page).toHaveURL(event.publicPath);

    const first = await buy(page);
    const ticket = page.getByRole("article");
    await expect(ticket).toContainText(event.name);
    await expect(ticket).toContainText("sáb., 15 jun. 2030, 21:00");
    await expect(ticket.locator(".selo")).toContainText("pendente");
    await expect(cardField(page)).toHaveCount(0);

    await buyAnother(page);
    await expect(cardField(page)).toHaveValue("");
    await expect(cardField(page)).toBeFocused();
    const second = await buy(page);
    expect(second).not.toBe(first);

    // Recarregar descarta a confirmação e não repete a compra.
    await page.reload();
    await expect(cardField(page)).toHaveValue("");
    await expect(page.getByText(REGISTERED)).toHaveCount(0);
  });

  test("cartão recusado mantém o número e o foco; com espaços é aceito", async ({
    page,
    browser,
  }) => {
    const event = await publishedEvent(browser);
    await logIn(page, PARTICIPANT);
    await page.goto(event.publicPath);
    for (const refused of ["400000000000001", "40000000000000001", "400000000000000a", ""]) {
      await cardField(page).fill(refused);
      await buyButton(page).click();
      await expect(cardField(page)).toHaveAccessibleDescription(
        `${CARD_ERROR} 16 dígitos. Pagamento simulado.`,
      );
      await expect(cardField(page)).toHaveValue(refused);
      await expect(cardField(page)).toBeFocused();
    }
    await buy(page, "4000 0000 0000 0001");
  });

  test("conta nova compra depois do cadastro", async ({ page, browser }) => {
    const event = await publishedEvent(browser);
    await page.goto(event.publicPath);
    await page.getByRole("link", { name: "Entrar para comprar" }).click();
    await page.getByRole("main").getByRole("link", { name: "Criar conta" }).click();
    await fillSignUp(page, { name: "Bia Reis", email: newEmail(), password: SEED_PASSWORD });
    await expect(page).toHaveURL(event.publicPath);
    await buy(page);
  });
});

test.describe("vagas", () => {
  test("a confirmação da última vaga continua na tela, e o resto mostra esgotado", async ({
    page,
    browser,
  }) => {
    const event = await publishedEvent(browser, { capacity: "1" });
    const other = await publishedEvent(browser);
    await logIn(page, PARTICIPANT);
    const old = await page.context().newPage();
    await old.goto(event.publicPath);
    await page.goto(event.publicPath);
    // A vitrine já visitada não pode voltar da memória do navegador sem o selo.
    await page.getByRole("link", { name: "Catraca" }).click();
    await expect(showcaseCard(page, event.name)).not.toContainText(SOLD_OUT);
    await showcaseCard(page, event.name).click();

    const code = await buy(page);
    await expect(page.locator(".codigo-ingresso")).toHaveText(code);
    await expect(soldOutMessage(page)).toHaveCount(0);
    await buyAnother(page);
    await expect(soldOutMessage(page)).toBeVisible();
    await expect(cardField(page)).toHaveCount(0);

    // Página aberta antes da última venda.
    await cardField(old).fill(CARDS.approvedFast);
    await buyButton(old).click();
    await expect(soldOutMessage(old)).toBeVisible();
    await expect(cardField(old)).toHaveCount(0);

    await page.getByRole("link", { name: "Catraca" }).click();
    await expect(showcaseCard(page, event.name).locator(".selo")).toContainText(SOLD_OUT);
    await expect(showcaseCard(page, other.name)).toBeVisible();
    await expect(showcaseCard(page, other.name)).not.toContainText(SOLD_OUT);

    const visitor = await (await browser.newContext()).newPage();
    for (const viewer of [visitor, event.organizer]) {
      await viewer.goto(event.publicPath);
      await expect(soldOutMessage(viewer)).toBeVisible();
      await expect(viewer.getByRole("link", { name: "Entrar para comprar" })).toHaveCount(0);
    }
  });

  test("a recusa lenta segura a vaga e depois a libera", async ({ page, browser }) => {
    const event = await publishedEvent(browser, { capacity: "1" });
    await logIn(page, PARTICIPANT);
    await page.goto(event.publicPath);
    await buy(page, CARDS.declinedSlow);
    await page.reload();
    await expect(soldOutMessage(page)).toBeVisible();
    await expect(async () => {
      await page.reload();
      await expect(cardField(page)).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 20_000 });
    await buy(page);
  });

  test("a lotação não fica abaixo das vagas ocupadas", async ({ page, browser }) => {
    const { organizer, ...event } = await publishedEvent(browser, { capacity: "5" });
    await logIn(page, PARTICIPANT);
    await page.goto(event.publicPath);
    for (let count = 1; count <= 3; count++) {
      await buy(page);
      await buyAnother(page);
    }
    const capacity = organizer.getByLabel("Lotação");
    const save = () => organizer.getByRole("button", { name: "Salvar alterações" }).click();

    await organizer.goto(event.path);
    await fillEvent(organizer, { capacity: "2", price: "0" });
    await save();
    await expect(capacity).toHaveAccessibleDescription(
      "A lotação não pode ser menor que as vagas ocupadas (3)",
    );
    await expect(organizer.getByLabel("Preço (R$)")).toHaveAccessibleDescription(
      "O preço deve ser maior que zero",
    );
    await expect(capacity).toHaveValue("2");
    await expect(capacity).toBeFocused();
    await organizer.reload();
    await expect(capacity).toHaveValue("5");

    for (const accepted of ["10", "3"]) {
      await fillEvent(organizer, { capacity: accepted });
      await save();
      await expect(organizer.getByText("Alterações salvas")).toBeVisible();
      await organizer.reload();
      await expect(capacity).toHaveValue(accepted);
    }
    await page.reload();
    await expect(soldOutMessage(page)).toBeVisible();
  });
});

test.describe("acesso", () => {
  test("visitante volta ao evento depois do login; organizador não compra", async ({
    page,
    browser,
  }) => {
    const event = await publishedEvent(browser);
    await page.goto(event.publicPath);
    await expect(cardField(page)).toHaveCount(0);
    await page.getByRole("link", { name: "Entrar para comprar" }).click();
    await expect(page).toHaveURL(`/entrar?voltar=${event.publicPath}`);
    await fillLogin(page, PARTICIPANT.email);
    await expect(page).toHaveURL(event.publicPath);
    await expect(cardField(page)).toBeVisible();

    await event.organizer.goto(event.publicPath);
    await expect(event.organizer.getByRole("heading", { level: 1 })).toHaveText(event.name);
    await expect(event.organizer.getByText("R$ 100,00")).toBeVisible();
    await expect(cardField(event.organizer)).toHaveCount(0);
    await expect(buyButton(event.organizer)).toHaveCount(0);
  });

  test("requisições diretas são conferidas no servidor", async ({ page, browser, request }) => {
    const event = await publishedEvent(browser, { capacity: "1" });
    const draft = await createEvent(event.organizer);
    await logIn(page, PARTICIPANT);
    await page.goto(event.publicPath);
    await cardField(page).fill(CARDS.approvedFast);
    const purchase = await captureAction(page, event.publicPath, () => buyButton(page).click());
    const participant = await sessionOf(browser, PARTICIPANT);

    const send = async (cookie: string, replace: [string, string] = ["", ""]) => {
      const response = await request.post(purchase.url, {
        data: Buffer.from(purchase.data.toString("latin1").replaceAll(...replace), "latin1"),
        headers: { ...purchase.headers, cookie },
        maxRedirects: 0,
      });
      return { response, body: await response.text() };
    };

    const visitor = await send("");
    expect(visitor.response.headers()["x-action-redirect"]).toContain(
      `/entrar?voltar=${event.publicPath}`,
    );
    const organizer = await send(await sessionOf(browser, ORGANIZER_A));
    expect(organizer.response.status()).toBe(403);
    expect(organizer.body).toContain("Acesso restrito a participantes");

    for (const id of [draft.id, randomUUID(), "abc"]) {
      const { response, body } = await send(participant, [event.id, id]);
      expect(response.status()).toBe(404);
      expect(body).toContain("Evento indisponível");
      expect(body).not.toContain(draft.name);
    }
    for (const card of ["400000000000001", "40000000000000001", "400000000000000a"]) {
      const { response, body } = await send(participant, [CARDS.approvedFast, card]);
      expect(response.status()).toBe(200);
      expect(body).toContain(CARD_ERROR);
      expect(body).not.toContain(card);
    }

    // Nenhuma tentativa acima ocupou a única vaga: a requisição original ainda compra.
    const accepted = await send(participant);
    expect(accepted.response.status()).toBe(200);
    expect(accepted.body).toMatch(/"code":"[A-Z0-9]{8}"/);
    expect(accepted.body).not.toContain(CARDS.approvedFast);
    const refused = await send(participant);
    expect(refused.body).toContain('"soldOut":true');
    // O navegador só sabe se há vaga, nunca quantas.
    expect(refused.body).not.toContain("availableSeats");
  });
});

test.describe("aparência", () => {
  test("formulário, confirmação e esgotado cabem em 320px e 1280px", async ({ page, browser }) => {
    const event = await publishedEvent(browser, {
      name: newEventForm().name.replaceAll(" ", "").padEnd(120, "M"),
      location: "M".repeat(160),
      capacity: "1",
    });
    await logIn(page, PARTICIPANT);
    await expectFits(page, event.publicPath);
    await buy(page);
    for (const width of [320, 1280]) await expectNoOverflow(page, width, "confirmação");
    await buyAnother(page);
    await expect(soldOutMessage(page)).toBeVisible();
    await expectFits(page, event.publicPath);
    await expectFits(page, "/");
  });

  test("a compra funciona só com o teclado", async ({ page, browser }) => {
    const event = await publishedEvent(browser);
    await logIn(page, PARTICIPANT);
    await page.goto(event.publicPath);
    await page.getByRole("button", { name: "Sair" }).focus();
    for (const control of [cardField(page), buyButton(page)]) {
      await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS("outline-style", "solid");
      await expect(control).toHaveCSS("outline-width", "3px");
    }
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.type(CARDS.approvedFast);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText(REGISTERED);
  });
});
