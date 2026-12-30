import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ORGANIZER_A, ORGANIZER_B, PARTICIPANT } from "../fixtures/accounts";
import { newEventForm } from "../fixtures/events";
import { createEvent, fillEvent, fillLogin, logIn } from "./support";

/** Cookie de uma sessão aberta em outro navegador. */
async function sessionOf(browser: Browser, account: { name: string; email: string }) {
  const context = await browser.newContext();
  await logIn(await context.newPage(), account);
  const [{ name, value }] = await context.cookies();
  await context.close();
  return `${name}=${value}`;
}

/** Guarda a requisição que o clique faria, sem deixá-la chegar ao servidor. */
async function captureAction(page: Page, path: string, submit: () => Promise<void>) {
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

test("a página de um evento só abre para o dono", async ({ page, browser, request }) => {
  await logIn(page, ORGANIZER_A);
  const event = await createEvent(page);
  const cookies = {
    visitor: "",
    participant: await sessionOf(browser, PARTICIPANT),
    other: await sessionOf(browser, ORGANIZER_B),
  };
  const get = (path: string, cookie: string) =>
    request.get(path, { headers: cookie ? { cookie } : {}, maxRedirects: 0 });

  const refused = [
    { cookie: cookies.visitor, status: 307, text: "" },
    { cookie: cookies.participant, status: 403, text: "Acesso restrito a organizadores" },
    { cookie: cookies.other, status: 404, text: "Evento não encontrado" },
  ];
  for (const { cookie, status, text } of refused) {
    const response = await get(event.path, cookie);
    expect(response.status()).toBe(status);
    const body = await response.text();
    expect(body).toContain(text);
    expect(body).not.toContain(event.name);
    expect(body).not.toContain(event.location);
  }
  const redirected = await get(event.path, cookies.visitor);
  expect(redirected.headers().location).toBe(`/entrar?voltar=${event.path}`);
  expect((await get("/organizador/eventos/novo", cookies.participant)).status()).toBe(403);

  const list = await get("/organizador", cookies.other);
  expect(list.status()).toBe(200);
  const body = await list.text();
  expect(body).not.toContain(event.name);
  expect(body).not.toContain(event.id);
});

test("evento de outro organizador e inexistente mostram a mesma página", async ({
  page,
  browser,
}) => {
  await logIn(page, ORGANIZER_A);
  const event = await createEvent(page);
  const context = await browser.newContext();
  const other = await context.newPage();
  await logIn(other, ORGANIZER_B);

  const screens = [];
  for (const id of [event.id, randomUUID(), "abc"]) {
    const response = await other.goto(`/organizador/eventos/${id}`);
    expect(response?.status()).toBe(404);
    screens.push(`${await other.title()}\n${await other.locator("body").innerText()}`);
  }
  expect(new Set(screens).size).toBe(1);
  await other.getByRole("link", { name: "Voltar para meus eventos" }).click();
  await expect(other).toHaveURL("/organizador");
  await context.close();
});

test("editar e publicar com outra sessão é recusado e nada muda", async ({
  page,
  browser,
  request,
}) => {
  await logIn(page, ORGANIZER_A);
  const event = await createEvent(page);
  const save = () => page.getByRole("button", { name: "Salvar alterações" }).click();

  await fillEvent(page, { name: newEventForm().name, price: "150,00" });
  const edit = await captureAction(page, event.path, save);
  await page.goto(event.path);
  await fillEvent(page, { capacity: "0" });
  const invalidEdit = await captureAction(page, event.path, save);
  await page.goto(event.path);
  const publish = await captureAction(page, event.path, () =>
    page.getByRole("button", { name: "Publicar" }).click(),
  );

  const visitor = { cookie: "" };
  const participant = { cookie: await sessionOf(browser, PARTICIPANT) };
  const other = { cookie: await sessionOf(browser, ORGANIZER_B) };
  for (const action of [edit, invalidEdit, publish]) {
    for (const [session, status] of [
      // O Next.js responde a uma action com 200 e o destino no cabeçalho conferido abaixo.
      [visitor, 200],
      [participant, 403],
      [other, 404],
    ] as const) {
      const response = await request.post(action.url, {
        data: action.data,
        headers: { ...action.headers, ...session },
        maxRedirects: 0,
      });
      expect(response.status()).toBe(status);
      const body = await response.text();
      expect(body).not.toContain(event.name);
      expect(body).not.toContain("A lotação deve ser");
      if (session === visitor) {
        expect(response.headers()["x-action-redirect"]).toContain(`/entrar?voltar=${event.path}`);
      }
    }
  }

  await page.goto(event.path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(event.name);
  await expect(page.getByLabel("Preço (R$)")).toHaveValue(event.price);
  await expect(page.locator(".selo")).toContainText("Rascunho");

  // Prova de que as requisições guardadas são válidas: com a sessão da dona, elas funcionam.
  const owner = { cookie: await sessionOf(browser, ORGANIZER_A) };
  for (const action of [edit, publish]) {
    const response = await request.post(action.url, {
      data: action.data,
      headers: { ...action.headers, ...owner },
    });
    expect(response.status()).toBe(200);
  }
  await page.reload();
  await expect(page.getByLabel("Preço (R$)")).toHaveValue("150,00");
  await expect(page.locator(".selo")).toContainText("Publicado");
});

test("trocar o identificador no formulário não alcança o evento de outro", async ({
  page,
  browser,
}) => {
  await logIn(page, ORGANIZER_A);
  const event = await createEvent(page);
  const context = await browser.newContext();
  const other = await context.newPage();
  await logIn(other, ORGANIZER_B);
  await createEvent(other);

  await other
    .locator('input[name="eventId"]')
    .evaluateAll((inputs, id) => {
      for (const input of inputs) (input as HTMLInputElement).value = id;
    }, event.id);
  await other.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(other.getByRole("heading", { name: "Evento não encontrado" })).toBeVisible();
  await context.close();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(event.name);
});

test("o evento aparece só na lista de quem o criou, e o login volta a ele", async ({ page }) => {
  await logIn(page, ORGANIZER_A);
  const event = await createEvent(page);
  const item = page.getByRole("main").getByText(event.name);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
  await logIn(page, ORGANIZER_B);
  await page.goto("/organizador");
  await expect(page.getByRole("heading", { name: "Meus eventos" })).toBeVisible();
  await expect(item).toHaveCount(0);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
  await page.goto(event.path);
  await fillLogin(page, ORGANIZER_A.email);
  await expect(page).toHaveURL(event.path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(event.name);
  await page.goto("/organizador");
  await expect(item).toBeVisible();
});
