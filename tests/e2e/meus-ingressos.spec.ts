import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { newEmail, ORGANIZER_A, SEED_PASSWORD } from "../fixtures/accounts";
import { newEventForm, type EventForm } from "../fixtures/events";
import { CARDS } from "../fixtures/tickets";
import {
  createEvent,
  expectFits,
  expectNoOverflow,
  fillLogin,
  fillSignUp,
  logIn,
  publishEvent,
  sessionOf,
} from "./support";

const LIST = "/meus-ingressos";
const EMPTY = "Você ainda não comprou ingressos";
const RELOAD_HINT = "Recarregue a página para atualizar.";

const tickets = (page: Page) => page.getByRole("article");
const headerLink = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Meus ingressos" });
const codes = (page: Page) => page.locator(".codigo-ingresso");

/** Evento publicado pela organizadora, em outro navegador. */
async function publishedEvent(browser: Browser, changes: Partial<EventForm> = {}) {
  const context = await browser.newContext();
  const organizer = await context.newPage();
  await logIn(organizer, ORGANIZER_A);
  const event = await createEvent(organizer, changes);
  await publishEvent(organizer);
  await context.close();
  return { ...event, publicPath: `/eventos/${event.id}` };
}

/** Conta nova e já conectada: a da seed recebe compras de outros testes ao mesmo tempo. */
async function newParticipant(page: Page, name = "Bia Reis") {
  const account = { name, email: newEmail() };
  await page.goto("/criar-conta");
  await fillSignUp(page, { ...account, password: SEED_PASSWORD });
  await page.getByRole("banner").getByText(name).waitFor();
  return account;
}

/** Compra e deixa a confirmação na tela. */
async function buy(page: Page, path: string, card = CARDS.approvedFast): Promise<string> {
  await page.goto(path);
  await page.getByLabel("Número do cartão").fill(card);
  await page.getByRole("button", { name: "Comprar", exact: true }).click();
  await page.getByText("Compra registrada.").waitFor();
  return codes(page).innerText();
}

async function logOut(page: Page) {
  await page.getByRole("button", { name: "Sair" }).click();
  await page.getByRole("banner").getByRole("link", { name: "Entrar" }).waitFor();
}

test.describe("lista", () => {
  // Cartões lentos: com os rápidos, a resposta poderia chegar antes de a lista abrir.
  for (const [card, answer] of [
    [CARDS.approvedSlow, "confirmado"],
    [CARDS.declinedSlow, "recusado"],
  ]) {
    test(`a compra aparece como pendente e, ao recarregar, como ${answer}`, async ({
      page,
      browser,
    }) => {
      const event = await publishedEvent(browser);
      await newParticipant(page);
      const code = await buy(page, event.publicPath, card);

      await page.getByRole("link", { name: "Ver meus ingressos" }).click();
      await expect(page).toHaveURL(LIST);
      await expect(tickets(page)).toHaveCount(1);
      await expect(tickets(page)).toContainText(event.name);
      await expect(tickets(page)).toContainText("sáb., 15 jun. 2030, 21:00");
      await expect(codes(page)).toHaveText(code);
      await expect(tickets(page).locator(".selo")).toContainText("pendente");
      await expect(page.getByText(RELOAD_HINT)).toBeVisible();

      await expect(async () => {
        await page.reload();
        await expect(tickets(page).locator(".selo")).toContainText(answer, { timeout: 500 });
      }).toPass({ timeout: 20_000 });
      await expect(codes(page)).toHaveText(code);
      await expect(tickets(page)).toContainText(event.name);
    });
  }

  test("a compra mais recente vem primeiro", async ({ page, browser }) => {
    const first = await publishedEvent(browser);
    const second = await publishedEvent(browser, { startsAt: "2030-07-20T19:30" });
    await newParticipant(page);
    const bought = [
      await buy(page, first.publicPath),
      await buy(page, second.publicPath),
      await buy(page, first.publicPath),
    ];
    await page.goto(LIST);
    await expect(codes(page)).toHaveText(bought.reverse());
    await expect(tickets(page).nth(1)).toContainText(second.name);
    await expect(tickets(page).nth(1)).toContainText("sáb., 20 jul. 2030, 19:30");
    await expect(tickets(page).filter({ hasText: first.name })).toHaveCount(2);
  });

  test("conta nova vê a lista vazia e o caminho para a vitrine", async ({ page }) => {
    await newParticipant(page);
    await page.goto(LIST);
    await expect(page.getByText(EMPTY)).toBeVisible();
    await expect(page.getByText(RELOAD_HINT)).toHaveCount(0);
    await expect(codes(page)).toHaveCount(0);
    await page.getByRole("main").getByRole("link", { name: "Ver eventos à venda" }).click();
    await expect(page).toHaveURL("/");
  });
});

test.describe("acesso", () => {
  test("outra conta no mesmo navegador vê só os próprios ingressos", async ({ page, browser }) => {
    const event = await publishedEvent(browser);
    const accounts = [];
    for (const name of ["Bia Reis", "Caio Melo"]) {
      const account = await newParticipant(page, name);
      accounts.push({ ...account, code: await buy(page, event.publicPath) });
      await headerLink(page).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus ingressos");
      await expect(codes(page)).toHaveText([accounts.at(-1)!.code]);
      await logOut(page);
    }
    const [first, second] = accounts;
    await logIn(page, first);
    // Pelo cabeçalho, sem recarregar: o navegador não pode mostrar a lista da conta anterior.
    await headerLink(page).click();
    await expect(codes(page)).toHaveText([first.code]);
    const response = await page.goto(LIST);
    await expect(codes(page)).toHaveText([first.code]);
    const body = await response!.text();
    for (const secret of [second.code, second.name, second.email]) {
      expect(body).not.toContain(secret);
    }
  });

  test("visitante, sessão encerrada e organizador não recebem a lista", async ({
    page,
    browser,
    request,
  }) => {
    await newParticipant(page);
    const [{ name, value }] = await page.context().cookies();
    const ended = `${name}=${value}`;
    const get = (cookie: string) =>
      request.get(LIST, { headers: cookie ? { cookie } : {}, maxRedirects: 0 });
    expect((await get(ended)).status()).toBe(200);
    await logOut(page);

    for (const cookie of ["", ended]) {
      const response = await get(cookie);
      expect(response.status()).toBe(307);
      expect(response.headers().location).toBe(`/entrar?voltar=${LIST}`);
    }
    const organizer = await get(await sessionOf(browser, ORGANIZER_A));
    expect(organizer.status()).toBe(403);
    expect(await organizer.text()).toContain("Acesso restrito a participantes");
  });

  test("o login volta à lista, mas leva o organizador à área dele", async ({ page, browser }) => {
    const event = await publishedEvent(browser);
    const account = await newParticipant(page);
    const code = await buy(page, event.publicPath);
    await logOut(page);

    await page.goto(LIST);
    await expect(page).toHaveURL(`/entrar?voltar=${LIST}`);
    await fillLogin(page, account.email);
    await expect(page).toHaveURL(LIST);
    await expect(codes(page)).toHaveText([code]);
    await logOut(page);

    await page.goto(LIST);
    await fillLogin(page, ORGANIZER_A.email);
    await expect(page).toHaveURL("/organizador");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus eventos");
  });

  test("só o participante tem o link no cabeçalho", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
    await expect(headerLink(page)).toHaveCount(0);
    await logIn(page, ORGANIZER_A);
    await page.goto("/");
    await expect(page.getByRole("banner").getByText(ORGANIZER_A.name)).toBeVisible();
    await expect(headerLink(page)).toHaveCount(0);
    await logOut(page);
    await newParticipant(page);
    await expect(headerLink(page)).toBeVisible();
  });
});

test.describe("aparência", () => {
  test("a lista vazia e a com ingressos cabem em 320px e 1280px", async ({ page, browser }) => {
    const event = await publishedEvent(browser, {
      name: newEventForm().name.replaceAll(" ", "").padEnd(120, "M"),
    });
    await newParticipant(page);
    await expectFits(page, LIST);
    await expect(page.getByText(EMPTY)).toBeVisible();
    await buy(page, event.publicPath);
    for (const width of [320, 1280]) await expectNoOverflow(page, width, "confirmação");
    await expectFits(page, LIST);
    await expect(tickets(page)).toContainText(event.name);
  });

  test("a lista funciona só com o teclado", async ({ page }) => {
    await newParticipant(page);
    await expect(page).toHaveURL("/");
    const press = async (key: string, control: Locator) => {
      await page.keyboard.press(key);
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS("outline-style", "solid");
      await expect(control).toHaveCSS("outline-width", "3px");
    };
    await page.reload();
    await press("Tab", page.getByRole("link", { name: "Catraca" }));
    await press("Tab", headerLink(page));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus ingressos");

    await page.getByRole("button", { name: "Sair" }).focus();
    await press("Tab", page.getByRole("link", { name: "Ver eventos à venda" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/");
  });
});
