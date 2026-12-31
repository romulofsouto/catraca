import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { ORGANIZER_A, ORGANIZER_B, PARTICIPANT } from "../fixtures/accounts";
import { newEventForm } from "../fixtures/events";
import { newPurchaseBody, partnerHeaders } from "../fixtures/partner";
import { CARDS } from "../fixtures/tickets";
import {
  cancelEvent,
  captureAction,
  checkIn,
  checkInSection,
  createEvent,
  EVENT_LABELS,
  expectNoOverflow,
  fillEvent,
  logIn,
  lowContrastTexts,
  publishEvent,
  query,
  refuseTicketUpdates,
  sessionOf,
  ticketsOf,
} from "./support";

const ADMITTED = "Entrada liberada";
const USED = "Ingresso já utilizado";
const NOT_CONFIRMED = "Ingresso não confirmado";
const INVALID = "Ingresso inválido para este evento";
const CANCELLED = "Evento cancelado";
const EMPTY = "Informe o código do ingresso";
const FAILURE = "Não foi possível validar o ingresso. Tente novamente";
const NEVER_ISSUED = "ZZZZZZZZ";

const field = (page: Page) => page.getByLabel("Código do ingresso");
const validate = (page: Page) => page.getByRole("button", { name: "Validar" });
const answer = (page: Page) => checkInSection(page).locator(".checkin");

async function expectReady(page: Page) {
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
}

/** Compra pela API de parceiros. */
async function buy(eventId: string, request: Page["request"], card = CARDS.approvedFast) {
  const response = await request.post(`/api/partner/events/${eventId}/purchases`, {
    headers: partnerHeaders(),
    data: newPurchaseBody(card),
  });
  expect(response.status()).toBe(202);
  return (await response.json()) as { ticketId: string; code: string };
}

async function ticketRow(id: string) {
  const [row] = await query<Awaited<ReturnType<typeof ticketsOf>>[number]>(
    "select * from tickets where id = $1",
    [id],
  );
  return row;
}

const expectStatus = (id: string, status: string, timeout = 5_000) =>
  expect.poll(async () => (await ticketRow(id)).status, { timeout }).toBe(status);

async function buyConfirmed(eventId: string, request: Page["request"]) {
  const ticket = await buy(eventId, request);
  await expectStatus(ticket.ticketId, "confirmed");
  return ticket;
}

/** Evento publicado com um ingresso confirmado, e a página de gestão recém-aberta. */
async function doorEvent(page: Page) {
  const event = await createEvent(page);
  await publishEvent(page);
  const ticket = await buyConfirmed(event.id, page.request);
  await page.goto(event.path);
  return { event, ...ticket };
}

test.beforeEach(({ page }) => logIn(page, ORGANIZER_A));

test.describe("respostas", () => {
  test("a primeira vez libera a entrada, e a segunda não", async ({ page }) => {
    const { ticketId, code } = await doorEvent(page);
    await checkIn(page, code, ADMITTED);
    await expect(answer(page)).toHaveClass("checkin ok");
    await expectReady(page);
    const admitted = await ticketRow(ticketId);
    expect(admitted).toMatchObject({ status: "confirmed", checked_in_at: expect.any(Date) });

    await checkIn(page, code, USED);
    await expect(answer(page)).toHaveClass("checkin nao");
    await expectReady(page);
    expect(await ticketRow(ticketId)).toEqual(admitted);

    await page.reload();
    await expect(answer(page)).toHaveCount(0);
  });

  test("código inexistente, de outro evento ou em um rascunho é inválido", async ({
    page,
    browser,
  }) => {
    test.setTimeout(60_000);
    const otherPage = await (await browser.newContext()).newPage();
    await logIn(otherPage, ORGANIZER_B);
    const foreign = await doorEvent(otherPage);
    const own = await doorEvent(page);
    const draft = await createEvent(page);
    await checkIn(page, own.code, INVALID);

    const target = await doorEvent(page);
    for (const code of [NEVER_ISSUED, "ABC", own.code, foreign.code]) {
      await checkIn(page, code, INVALID);
      await expectReady(page);
    }
    await expect(page.getByText(foreign.event.name)).toHaveCount(0);
    await page.goto(draft.path);
    await checkIn(page, target.code, INVALID);
    for (const { ticketId } of [own, foreign, target]) {
      expect((await ticketRow(ticketId)).checked_in_at).toBeNull();
    }
  });

  test("ingresso pendente ou recusado não está confirmado", async ({ page }) => {
    const { event } = await doorEvent(page);
    const declined = await buy(event.id, page.request, CARDS.declinedFast);
    await expectStatus(declined.ticketId, "declined");
    const pending = await buy(event.id, page.request, CARDS.approvedSlow);
    for (const { ticketId, code } of [pending, declined]) {
      await checkIn(page, code, NOT_CONFIRMED);
      expect((await ticketRow(ticketId)).checked_in_at).toBeNull();
    }
  });
});

test.describe("campo", () => {
  test("aceita minúsculas, espaços e Enter", async ({ page }) => {
    const { code } = await doorEvent(page);
    await field(page).fill(` ${code.toLowerCase()} `);
    await field(page).press("Enter");
    await expect(answer(page)).toHaveText(`${ADMITTED}${code}`);
    await expectReady(page);
  });

  test("código vazio é um erro do campo", async ({ page }) => {
    await doorEvent(page);
    for (const typed of ["", "   "]) {
      await field(page).fill(typed);
      await validate(page).click();
      await expect(field(page)).toHaveAccessibleDescription(EMPTY);
      await expect(checkInSection(page).getByText(EMPTY)).toBeVisible();
      await expect(answer(page)).toHaveCount(0);
      await expectReady(page);
      await page.reload();
    }
    // A resposta seguinte tira o erro da tela.
    await validate(page).click();
    await expect(checkInSection(page).getByText(EMPTY)).toBeVisible();
    await checkIn(page, NEVER_ISSUED, INVALID);
    await expect(checkInSection(page).getByText(EMPTY)).toHaveCount(0);
  });

  test("durante a conferência, a resposta anterior sai e o campo não aceita digitação", async ({
    page,
  }) => {
    const { event, code } = await doorEvent(page);
    await checkIn(page, NEVER_ISSUED, INVALID);
    const release = Promise.withResolvers<void>();
    await page.route(`**${event.path}`, async (route) => {
      if (route.request().method() === "POST") await release.promise;
      await route.continue();
    });
    await field(page).fill(code);
    await field(page).press("Enter");
    await expect(page.getByRole("button", { name: "Validando…" })).toBeDisabled();
    await expect(answer(page)).toHaveCount(0);
    await expect(field(page)).toBeFocused();
    await page.keyboard.type("X");
    await expect(field(page)).toHaveValue(code);
    release.resolve();
    await expect(answer(page)).toHaveText(`${ADMITTED}${code}`);
    await expectReady(page);
  });

  test("o que foi digitado na edição continua lá", async ({ page }) => {
    const { event, code } = await doorEvent(page);
    const { name } = newEventForm();
    await fillEvent(page, { name });
    await checkIn(page, code, ADMITTED);
    await expect(page.getByLabel(EVENT_LABELS.name)).toHaveValue(name);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(event.name);
    const [row] = await query<{ name: string }>("select name from events where id = $1", [
      event.id,
    ]);
    expect(row.name).toBe(event.name);
  });
});

test.describe("evento cancelado", () => {
  test("ninguém entra, e a resposta segue a ordem de R10", async ({ page }) => {
    const { event, ...admitted } = await doorEvent(page);
    const confirmed = await buyConfirmed(event.id, page.request);
    await checkIn(page, admitted.code, ADMITTED);
    const pending = await buy(event.id, page.request, CARDS.approvedSlow);
    const { checked_in_at } = await ticketRow(admitted.ticketId);
    await cancelEvent(page);

    for (const { code } of [confirmed, admitted, pending]) {
      await checkIn(page, code, CANCELLED);
      await expectReady(page);
    }
    await checkIn(page, NEVER_ISSUED, INVALID);
    await page.reload();
    await checkIn(page, confirmed.code, CANCELLED);
    await validate(page).click();
    await expect(checkInSection(page).getByText(EMPTY)).toBeVisible();

    expect(await ticketRow(admitted.ticketId)).toMatchObject({ status: "refunded", checked_in_at });
    for (const [{ ticketId }, status] of [
      [confirmed, "refunded"],
      [pending, "cancelled"],
    ] as const) {
      expect(await ticketRow(ticketId)).toMatchObject({ status, checked_in_at: null });
    }
  });

  test("a página aberta antes do cancelamento vai ao estado atual", async ({ page, context }) => {
    const { event, code } = await doorEvent(page);
    const other = await context.newPage();
    await other.goto(event.path);
    await cancelEvent(other);

    await expect(page.locator(".selo")).toContainText("Publicado");
    await checkIn(page, code, CANCELLED);
    await expect(page.locator(".selo")).toContainText("Cancelado");
    await expect(page.getByLabel(EVENT_LABELS.name)).toHaveCount(0);
    await expect(answer(page)).toHaveText(`${CANCELLED}${code}`);
    await expectReady(page);
  });
});

test.describe("ingressos dos dois canais", () => {
  /** A consulta de ingresso, como o parceiro a vê. */
  async function partnerView(page: Page, id: string) {
    const response = await page.request.get(`/api/partner/tickets/${id}`, {
      headers: partnerHeaders(),
    });
    expect(response.status()).toBe(200);
    return response.json();
  }

  test("vitrine: pendente não entra, e confirmado entra", async ({ page, browser }) => {
    test.setTimeout(60_000);
    const event = await createEvent(page);
    await publishEvent(page);
    const participant = await (await browser.newContext()).newPage();
    await logIn(participant, PARTICIPANT);
    await participant.goto(`/eventos/${event.id}`);
    await participant.getByLabel("Número do cartão").fill(CARDS.approvedSlow);
    await participant.getByRole("button", { name: "Comprar", exact: true }).click();
    const code = await participant.locator(".codigo-ingresso").innerText();
    const [{ id }] = await ticketsOf(event.id);

    await checkIn(page, code, NOT_CONFIRMED);
    expect(await partnerView(page, id)).toMatchObject({ status: "pending", checkedIn: false });
    await expectStatus(id, "confirmed", 20_000);
    await checkIn(page, code, ADMITTED);
    await participant.goto("/meus-ingressos");
    const item = participant.getByRole("article").filter({ hasText: code });
    await expect(item.locator(".selo")).toContainText("confirmado");

    // Depois do cancelamento, nem este nem um comprado pela API entram.
    const partner = await buyConfirmed(event.id, page.request);
    await cancelEvent(page);
    for (const refused of [code, partner.code]) await checkIn(page, refused, CANCELLED);
    expect(await partnerView(page, id)).toMatchObject({ status: "refunded", checkedIn: true });
    expect(await partnerView(page, partner.ticketId)).toMatchObject({
      status: "refunded",
      checkedIn: false,
    });
  });

  test("parceiro: a consulta passa a informar o check-in, com o mesmo estado", async ({ page }) => {
    const { event, ticketId, code } = await doorEvent(page);
    const before = { ticketId, code, eventId: event.id, status: "confirmed", checkedIn: false };
    expect(await partnerView(page, ticketId)).toStrictEqual(before);
    await checkIn(page, code, ADMITTED);
    expect(await partnerView(page, ticketId)).toStrictEqual({ ...before, checkedIn: true });
    await checkIn(page, code, USED);
    expect(await partnerView(page, ticketId)).toStrictEqual({ ...before, checkedIn: true });
  });
});

test.describe("falha", () => {
  test("ninguém entra, o código fica no campo e o mesmo botão tenta de novo", async ({ page }) => {
    const { event, ticketId, code } = await doorEvent(page);
    const restore = await refuseTicketUpdates(event.id);
    try {
      // Duas vezes: a segunda falha não pode limpar o campo.
      await field(page).fill(code);
      for (let attempt = 0; attempt < 2; attempt++) {
        await validate(page).click();
        await expect(checkInSection(page).getByRole("alert")).toHaveText(FAILURE);
        await expect(answer(page)).toHaveCount(0);
        await expect(field(page)).toHaveValue(code);
        await expect(field(page)).toBeFocused();
      }
      for (const width of [320, 1280]) await expectNoOverflow(page, width, "falha");
      expect((await ticketRow(ticketId)).checked_in_at).toBeNull();
    } finally {
      await restore();
    }
    await validate(page).click();
    await expect(answer(page)).toHaveText(`${ADMITTED}${code}`);
    await expect(page.getByText(FAILURE)).toHaveCount(0);
    await expectReady(page);
  });
});

test.describe("requisições diretas", () => {
  test("só a dona faz check-in, e só uma tentativa simultânea entra", async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(60_000);
    const { event, ticketId, code } = await doorEvent(page);
    await field(page).fill(code);
    const action = await captureAction(page, event.path, () => validate(page).click());

    const send = async (cookie: string, eventId = event.id, typed = code) => {
      const data = action.data
        .toString("utf8")
        .replaceAll(event.id, eventId)
        .replaceAll(code, typed);
      const response = await request.post(action.url, {
        data: Buffer.from(data, "utf8"),
        headers: { ...action.headers, cookie },
        maxRedirects: 0,
      });
      return { response, body: await response.text() };
    };

    const visitor = await send("");
    expect(visitor.response.headers()["x-action-redirect"]).toContain(
      `/entrar?voltar=${event.path}`,
    );
    const participant = await send(await sessionOf(browser, PARTICIPANT));
    expect(participant.response.status()).toBe(403);
    expect(participant.body).toContain("Acesso restrito a organizadores");
    const owner = await sessionOf(browser, ORGANIZER_A);
    const other = await send(await sessionOf(browser, ORGANIZER_B));
    expect(other.body).not.toContain(event.name);
    for (const { response, body } of [
      other,
      await send(owner, randomUUID()),
      await send(owner, "abc"),
    ]) {
      expect(response.status()).toBe(404);
      expect(body).toContain("Evento não encontrado");
      expect(body).not.toContain(ADMITTED);
    }
    for (const typed of ["ABC", "ABCDEFGHJ", "AB-DEF12", "ÁBCDEF12"]) {
      const { response, body } = await send(owner, event.id, typed);
      expect(response.status()).toBe(200);
      expect(body).toContain(INVALID);
    }
    expect((await ticketRow(ticketId)).checked_in_at).toBeNull();

    const bodies = (await Promise.all(Array.from({ length: 10 }, () => send(owner)))).map(
      ({ body }) => body,
    );
    expect(bodies.filter((body) => body.includes(ADMITTED))).toHaveLength(1);
    expect(bodies.filter((body) => body.includes(USED))).toHaveLength(9);
    expect((await ticketRow(ticketId)).checked_in_at).toBeInstanceOf(Date);
  });
});

test.describe("aparência", () => {
  test("as respostas e o erro cabem em 320px e 1280px", async ({ page }) => {
    const { code } = await doorEvent(page);
    const expectFitsNow = async (label: string) => {
      for (const width of [320, 1280]) {
        await expectNoOverflow(page, width, label);
        const texts = checkInSection(page).locator(".checkin, .checkin span, .erro");
        for (const text of await texts.all()) {
          const box = (await text.boundingBox())!;
          expect(box.x, label).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, label).toBeLessThanOrEqual(width);
        }
        if (width > 320) continue;
        const section = (await checkInSection(page).boundingBox())!;
        const form = (await page.getByLabel(EVENT_LABELS.name).boundingBox())!;
        expect(section.y + section.height).toBeLessThan(form.y);
      }
    };
    await expectFitsNow("sem resposta");
    await checkIn(page, code, ADMITTED);
    await expectFitsNow(ADMITTED);
    // A resposta mais longa, com o código mais largo que o campo aceita.
    await checkIn(page, "W".repeat(12), INVALID);
    await expectFitsNow(INVALID);
    await validate(page).click();
    await expect(checkInSection(page).getByText(EMPTY)).toBeVisible();
    await expectFitsNow(EMPTY);
  });

  test("dois códigos seguidos só com o teclado", async ({ page }) => {
    const { code } = await doorEvent(page);
    const expectFocusRing = async (control: ReturnType<typeof field>) => {
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS("outline-style", "solid");
      await expect(control).toHaveCSS("outline-width", "3px");
    };
    await page.getByRole("button", { name: "Cancelar evento" }).focus();
    await page.keyboard.press("Tab");
    await expectFocusRing(field(page));
    await page.keyboard.type(code);
    await page.keyboard.press("Tab");
    await expectFocusRing(validate(page));
    await page.keyboard.press("Enter");
    await expect(answer(page)).toHaveText(`${ADMITTED}${code}`);
    await expectFocusRing(field(page));
    await page.keyboard.type(code);
    await page.keyboard.press("Enter");
    await expect(answer(page)).toHaveText(`${USED}${code}`);
    await expectFocusRing(field(page));
  });

  test("os textos têm contraste nos dois temas", async ({ page }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const { event, code } = await doorEvent(page);
      await expect(page.locator("html[data-theme=dark]")).toHaveCount(
        colorScheme === "dark" ? 1 : 0,
      );
      const expectContrast = async () =>
        expect(await lowContrastTexts(page, "body")).toEqual({ checked: true, low: [] });

      for (const message of [ADMITTED, USED]) {
        await checkIn(page, code, message);
        await expectContrast();
      }
      await validate(page).click();
      await expect(checkInSection(page).getByText(EMPTY)).toBeVisible();
      await expectContrast();

      const other = await buyConfirmed(event.id, page.request);
      const restore = await refuseTicketUpdates(event.id);
      try {
        await field(page).fill(other.code);
        await validate(page).click();
        await expect(checkInSection(page).getByRole("alert")).toHaveText(FAILURE);
        await expectContrast();
      } finally {
        await restore();
      }
    }
  });
});
