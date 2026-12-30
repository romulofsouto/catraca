import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  newEmail,
  ORGANIZER_A,
  ORGANIZER_B,
  PARTICIPANT,
  SEED_PASSWORD,
} from "../fixtures/accounts";
import { newEventForm, type EventForm } from "../fixtures/events";
import { newPurchaseBody, partnerHeaders } from "../fixtures/partner";
import { CARDS } from "../fixtures/tickets";
import {
  cancelEvent,
  captureAction,
  createEvent,
  expectNoOverflow,
  fillEvent,
  fillSignUp,
  logIn,
  publishEvent,
  query,
  sessionOf,
  ticketsOf,
} from "./support";

const CANCELLED = "Evento cancelado";
const CANNOT_CHANGE = "Evento cancelado não pode ser alterado";
const ALREADY_CANCELLED = "Este evento já foi cancelado";
const ONLY_PUBLISHED = "Só eventos publicados podem ser cancelados";
const FAILURE = "Não foi possível cancelar o evento. Tente novamente";
const WARNING =
  "Os ingressos confirmados serão estornados e os pendentes, cancelados. Esta ação não pode ser desfeita.";

const dialog = (page: Page) => page.getByRole("dialog");
/** O botão da página; o do diálogo tem o mesmo nome. */
const cancelButton = (page: Page) => page.locator("button.risco", { hasText: "Cancelar evento" });
const confirmButton = (page: Page) =>
  dialog(page).getByRole("button", { name: "Cancelar evento" });
const keepButton = (page: Page) => dialog(page).getByRole("button", { name: "Manter evento" });
const message = (page: Page, text: string) =>
  page.locator(".aviso").getByText(text, { exact: true });

async function publishedEvent(page: Page, changes: Partial<EventForm> = {}) {
  const event = await createEvent(page, changes);
  await publishEvent(page);
  return event;
}

async function eventRow(id: string) {
  const [row] = await query<Record<string, unknown>>("select * from events where id = $1", [id]);
  return row;
}

const statusOf = async (id: string) => (await eventRow(id)).status;

/** Compra pela API de parceiros. */
async function buy(eventId: string, request: Page["request"], card = CARDS.approvedFast) {
  const response = await request.post(`/api/partner/events/${eventId}/purchases`, {
    headers: partnerHeaders(),
    data: newPurchaseBody(card),
  });
  expect(response.status()).toBe(202);
  return (await response.json()) as { ticketId: string; code: string };
}

/** Selo de cancelado, sem formulário e sem botões. */
async function expectCancelledPage(page: Page) {
  await expect(page.locator(".selo")).toContainText("Cancelado");
  await expect(page.getByLabel("Nome")).toHaveCount(0);
  for (const name of ["Salvar alterações", "Publicar", "Cancelar evento"]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
}

test.beforeEach(({ page }) => logIn(page, ORGANIZER_A));

test.describe("confirmação", () => {
  test("o diálogo avisa, e desistir não muda nada", async ({ page }) => {
    const event = await createEvent(page);
    await expect(cancelButton(page)).toHaveCount(0);
    await publishEvent(page);

    for (const giveUp of [
      () => keepButton(page).click(),
      () => page.keyboard.press("Escape"),
    ]) {
      await cancelButton(page).click();
      await expect(dialog(page)).toHaveAccessibleName("Cancelar este evento?");
      await expect(dialog(page)).toHaveAccessibleDescription(WARNING);
      await expect(dialog(page).getByText(WARNING)).toBeVisible();
      await expect(keepButton(page)).toBeFocused();
      await giveUp();
      await expect(dialog(page)).toHaveCount(0);
      await expect(cancelButton(page)).toBeFocused();
    }
    expect(await statusOf(event.id)).toBe("published");
  });

  test("cancelar troca o formulário e os botões pela mensagem, que some ao recarregar", async ({
    page,
  }) => {
    const event = await publishedEvent(page);
    await page.reload();
    await cancelEvent(page);
    await expect(message(page, CANCELLED)).toBeFocused();
    await expect(dialog(page)).toHaveCount(0);
    await expectCancelledPage(page);
    await expect(page).toHaveURL(event.path);

    await page.reload();
    await expectCancelledPage(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(event.name);
    await expect(page.locator(".aviso")).toHaveCount(0);
  });

  test("publicar e cancelar na mesma visita deixa só a última mensagem", async ({ page }) => {
    await publishedEvent(page);
    await cancelEvent(page);
    await expectCancelledPage(page);
    await expect(page.locator(".aviso")).toHaveText([CANCELLED]);
  });

  test("durante o envio os botões ficam presos e Esc não fecha", async ({ page }) => {
    const event = await publishedEvent(page);
    const release = Promise.withResolvers<void>();
    await page.route(`**${event.path}`, async (route) => {
      if (route.request().method() === "POST") await release.promise;
      await route.continue();
    });
    await cancelButton(page).click();
    await confirmButton(page).click();
    await expect(dialog(page).getByRole("button", { name: "Cancelando…" })).toBeDisabled();
    await expect(keepButton(page)).toBeDisabled();
    // Duas vezes: na segunda, o Chrome ignora quem só impede o evento `cancel`.
    for (let press = 0; press < 2; press++) await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeVisible();
    release.resolve();
    await expect(message(page, CANCELLED)).toBeVisible();
  });
});

test.describe("página desatualizada", () => {
  test("editar, publicar e cancelar levam ao estado atual, com a recusa", async ({
    page,
    context,
  }) => {
    const event = await createEvent(page);
    const [draft, editing, cancelling] = [
      await context.newPage(),
      await context.newPage(),
      await context.newPage(),
    ];
    await draft.goto(event.path);
    await publishEvent(page);
    for (const old of [editing, cancelling]) await old.goto(event.path);
    await cancelEvent(page);
    const before = await eventRow(event.id);

    await expect(editing.locator(".selo")).toContainText("Publicado");
    await fillEvent(editing, { name: newEventForm().name, price: "0" });
    await editing.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(message(editing, CANNOT_CHANGE)).toBeVisible();

    await expect(draft.locator(".selo")).toContainText("Rascunho");
    await draft.getByRole("button", { name: "Publicar" }).click();
    await expect(message(draft, CANNOT_CHANGE)).toBeVisible();

    await cancelButton(cancelling).click();
    await confirmButton(cancelling).click();
    await expect(message(cancelling, ALREADY_CANCELLED)).toBeFocused();

    for (const old of [editing, draft, cancelling]) {
      await expectCancelledPage(old);
      await expect(old.locator(".aviso")).toHaveCount(1);
    }
    expect(await eventRow(event.id)).toEqual(before);
  });
});

test.describe("falha", () => {
  test("nada muda, e o mesmo botão tenta de novo", async ({ page }) => {
    const event = await publishedEvent(page);
    const { ticketId } = await buy(event.id, page.request);
    const ticketStatus = async () => (await ticketsOf(event.id))[0].status;
    await expect.poll(ticketStatus, { timeout: 5_000 }).toBe("confirmed");

    // Uma regra temporária no banco recusa mudar os ingressos deste evento.
    const rule = `falha_${randomUUID().replaceAll("-", "")}`;
    await query(
      `create function ${rule}() returns trigger language plpgsql as
       $$ begin raise exception 'ingressos bloqueados'; end $$`,
      [],
    );
    try {
      await query(
        `create trigger ${rule} before update on tickets for each row
         when (old.event_id = '${event.id}') execute function ${rule}()`,
        [],
      );
      await cancelButton(page).click();
      await confirmButton(page).click();
      await expect(dialog(page).getByRole("alert")).toHaveText(FAILURE);
      await expect(confirmButton(page)).toBeFocused();
      for (const width of [320, 1280]) await expectNoOverflow(page, width, "falha");
      expect(await statusOf(event.id)).toBe("published");
      expect(await ticketStatus()).toBe("confirmed");

      // Quem desiste e volta não encontra a falha anterior.
      await keepButton(page).click();
      await cancelButton(page).click();
      await expect(dialog(page)).toBeVisible();
      await expect(page.getByText(FAILURE)).toHaveCount(0);
      await confirmButton(page).click();
      await expect(dialog(page).getByRole("alert")).toHaveText(FAILURE);
    } finally {
      await query(`drop function ${rule}() cascade`, []);
    }

    await confirmButton(page).click();
    await expect(message(page, CANCELLED)).toBeVisible();
    await expect(page.getByText(FAILURE)).toHaveCount(0);
    expect(await ticketsOf(event.id)).toMatchObject([{ id: ticketId, status: "refunded" }]);
  });
});

test.describe("requisições diretas", () => {
  test("só a dona cancela, e só um evento publicado", async ({ page, browser, request }) => {
    test.setTimeout(60_000);
    const draft = await createEvent(page);
    const target = await createEvent(page);
    await fillEvent(page, { name: newEventForm().name });
    const save = () => page.getByRole("button", { name: "Salvar alterações" }).click();
    const edit = await captureAction(page, target.path, save);
    await page.goto(target.path);
    await fillEvent(page, { capacity: "0", price: "0" });
    const invalidEdit = await captureAction(page, target.path, save);
    await page.goto(target.path);
    const publish = await captureAction(page, target.path, () =>
      page.getByRole("button", { name: "Publicar" }).click(),
    );
    await page.goto(target.path);
    await publishEvent(page);
    await buy(target.id, request);
    await cancelButton(page).click();
    const cancel = await captureAction(page, target.path, () => confirmButton(page).click());

    const send = async (action: typeof cancel, cookie: string, eventId = target.id) => {
      const data = action.data.toString("latin1").replaceAll(target.id, eventId);
      const response = await request.post(action.url, {
        data: Buffer.from(data, "latin1"),
        headers: { ...action.headers, cookie },
        maxRedirects: 0,
      });
      return { response, body: await response.text() };
    };

    const visitor = await send(cancel, "");
    expect(visitor.response.headers()["x-action-redirect"]).toContain(
      `/entrar?voltar=${target.path}`,
    );
    const participant = await send(cancel, await sessionOf(browser, PARTICIPANT));
    expect(participant.response.status()).toBe(403);
    expect(participant.body).toContain("Acesso restrito a organizadores");
    const owner = await sessionOf(browser, ORGANIZER_A);
    const other = await send(cancel, await sessionOf(browser, ORGANIZER_B));
    expect(other.body).not.toContain(target.name);
    for (const { response, body } of [
      other,
      await send(cancel, owner, randomUUID()),
      await send(cancel, owner, "abc"),
    ]) {
      expect(response.status()).toBe(404);
      expect(body).toContain("Evento não encontrado");
    }
    const refusedDraft = await send(cancel, owner, draft.id);
    expect(refusedDraft.response.status()).toBe(200);
    expect(refusedDraft.body).toContain(ONLY_PUBLISHED);
    expect(await statusOf(draft.id)).toBe("draft");
    expect(await statusOf(target.id)).toBe("published");
    expect(["pending", "confirmed"]).toContain((await ticketsOf(target.id))[0].status);

    // A mesma requisição, com a sessão da dona, funciona; repetida, é recusada.
    const accepted = await send(cancel, owner);
    expect(accepted.body).toContain('"cancelled":true');
    const [event, tickets] = [await eventRow(target.id), await ticketsOf(target.id)];
    expect(event.status).toBe("cancelled");
    expect((await send(cancel, owner)).body).toContain(ALREADY_CANCELLED);
    for (const action of [edit, invalidEdit, publish]) {
      const { response, body } = await send(action, owner);
      expect(response.status()).toBe(200);
      expect(body).toContain(CANNOT_CHANGE);
      expect(body).not.toContain("O preço deve ser maior que zero");
    }
    expect(await eventRow(target.id)).toEqual(event);
    expect(await ticketsOf(target.id)).toEqual(tickets);
  });
});

test.describe("efeitos nas outras páginas e na API", () => {
  test("o cancelamento alcança todos os ingressos e todas as listas", async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(60_000);
    // A página da organizadora fica aberta desde antes das vendas.
    const event = await publishedEvent(page);
    const participant = await (await browser.newContext()).newPage();
    await participant.goto("/criar-conta");
    await fillSignUp(participant, {
      name: "Bia Reis",
      email: newEmail(),
      password: SEED_PASSWORD,
    });
    await participant.getByRole("banner").getByText("Bia Reis").waitFor();
    const buyOnShowcase = async (card: string) => {
      await participant.goto(`/eventos/${event.id}`);
      await participant.getByLabel("Número do cartão").fill(card);
      await participant.getByRole("button", { name: "Comprar", exact: true }).click();
      return participant.locator(".codigo-ingresso").innerText();
    };
    const ticketByCode = async (code: string) =>
      (await ticketsOf(event.id)).find((ticket) => ticket.code === code)!;
    const statusByCode = async (code: string) => (await ticketByCode(code)).status;

    const confirmed = await buyOnShowcase(CARDS.approvedFast);
    const declined = await buyOnShowcase(CARDS.declinedFast);
    const partnerConfirmed = await buy(event.id, request);
    for (const [code, answer] of [
      [confirmed, "confirmed"],
      [declined, "declined"],
      [partnerConfirmed.code, "confirmed"],
    ]) {
      await expect.poll(() => statusByCode(code), { timeout: 5_000 }).toBe(answer);
    }
    const buying = await participant.context().newPage();
    await buying.goto(`/eventos/${event.id}`);
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/");
    await expect(visitor.getByText(event.name)).toBeVisible();

    // Respostas lentas, para que os dois ainda estejam pendentes no cancelamento.
    const pending = await buyOnShowcase(CARDS.approvedSlow);
    const partnerPending = await buy(event.id, request, CARDS.declinedSlow);
    await participant.goto("/meus-ingressos");
    const badge = (code: string) =>
      participant.getByRole("article").filter({ hasText: code }).locator(".selo");
    await expect(badge(confirmed)).toContainText("confirmado");
    await expect(badge(pending)).toContainText("pendente");
    const before = await ticketsOf(event.id);

    await cancelEvent(page);
    await expectCancelledPage(page);

    const final: Record<string, string> = {
      [confirmed]: "refunded",
      [pending]: "cancelled",
      [declined]: "declined",
      [partnerConfirmed.code]: "refunded",
      [partnerPending.code]: "cancelled",
    };
    const expected = before.map((ticket) => ({ ...ticket, status: final[ticket.code] }));
    expect(await ticketsOf(event.id)).toEqual(expected);

    // Participante: a lista mostra os novos estados, e a compra em curso é recusada.
    await participant.reload();
    for (const [code, label] of [
      [confirmed, "estornado"],
      [pending, "cancelado"],
      [declined, "recusado"],
    ]) {
      await expect(badge(code)).toContainText(label);
      await expect(participant.getByRole("article").filter({ hasText: code })).toContainText(
        event.name,
      );
    }
    await buying.getByLabel("Número do cartão").fill(CARDS.approvedFast);
    await buying.getByRole("button", { name: "Comprar", exact: true }).click();
    await expect(buying.getByRole("heading", { name: "Evento indisponível" })).toBeVisible();

    // Vitrine, endereço público e lista da organizadora.
    await visitor.reload();
    await expect(visitor.getByRole("heading", { name: "Eventos à venda" })).toBeVisible();
    await expect(visitor.getByText(event.name)).toHaveCount(0);
    const publicPage = await visitor.goto(`/eventos/${event.id}`);
    expect(publicPage?.status()).toBe(404);
    const body = (await publicPage?.text()) ?? "";
    expect(body).toContain("Evento indisponível");
    expect(body).not.toContain(event.name);
    await page.getByRole("banner").getByRole("link", { name: "Meus eventos" }).click();
    const item = page.getByRole("main").getByRole("link").filter({ hasText: event.name });
    await expect(item).toContainText("Cancelado");

    // API de parceiros.
    const headers = partnerHeaders();
    const listed = await (await request.get("/api/partner/events", { headers })).json();
    expect(listed.map(({ id }: { id: string }) => id)).not.toContain(event.id);
    const refused = await request.post(`/api/partner/events/${event.id}/purchases`, {
      headers,
      data: newPurchaseBody(),
    });
    expect(refused.status()).toBe(404);
    expect(await refused.json()).toEqual({ error: "event_not_available" });
    for (const [{ ticketId, code }, status] of [
      [partnerConfirmed, "refunded"],
      [partnerPending, "cancelled"],
    ] as const) {
      const response = await request.get(`/api/partner/tickets/${ticketId}`, { headers });
      expect(response.status()).toBe(200);
      expect(await response.json()).toMatchObject({ code, status });
    }

    // As respostas lentas do gateway chegam depois e não mudam nada.
    const unanswered = async () =>
      (
        await query(
          `select 1 from simulated_charges join tickets on tickets.id = ticket_id
           where event_id = $1 and answered_at is null`,
          [event.id],
        )
      ).length;
    await expect.poll(unanswered, { timeout: 20_000 }).toBe(0);
    expect(await ticketsOf(event.id)).toEqual(expected);
  });
});

/** Textos visíveis de um trecho da página com contraste abaixo do limite da WCAG 2.2 AA. */
async function lowContrastTexts(page: Page, selector: string) {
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

test.describe("aparência", () => {
  test("publicado, com o diálogo e cancelado cabem em 320px e 1280px", async ({ page }) => {
    await publishedEvent(page, {
      name: newEventForm().name.replaceAll(" ", "").padEnd(120, "M"),
    });
    const expectFitsNow = async (label: string) => {
      for (const width of [320, 1280]) await expectNoOverflow(page, width, label);
    };
    await expectFitsNow("publicado, com a mensagem");
    await page.reload();
    await expectFitsNow("publicado");
    await cancelButton(page).click();
    for (const width of [320, 1280]) {
      await expectNoOverflow(page, width, "diálogo");
      for (const part of [dialog(page), dialog(page).getByText(WARNING)]) {
        const box = (await part.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThanOrEqual(800);
      }
    }
    await confirmButton(page).click();
    await expect(message(page, CANCELLED)).toBeVisible();
    await expectFitsNow("cancelado, com a mensagem");
    await page.reload();
    await expectCancelledPage(page);
    await expectFitsNow("cancelado");
  });

  test("o cancelamento funciona só com o teclado", async ({ page }) => {
    await publishedEvent(page);
    await page.reload();
    const expectFocusRing = async (control: ReturnType<typeof cancelButton>) => {
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS("outline-style", "solid");
      await expect(control).toHaveCSS("outline-width", "3px");
    };
    await page.getByRole("button", { name: "Sair" }).focus();
    await page.keyboard.press("Tab");
    await expectFocusRing(cancelButton(page));
    await page.keyboard.press("Enter");
    await expectFocusRing(keepButton(page));

    // Dá mais de uma volta: o foco pode ir ao navegador, mas nunca à página de trás.
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press("Tab");
      const outside = await page.evaluate(() => {
        const { activeElement, body } = document;
        return activeElement !== body && !activeElement?.closest("dialog");
      });
      expect(outside).toBe(false);
    }
    await keepButton(page).focus();
    await page.keyboard.press("Tab");
    await expectFocusRing(confirmButton(page));
    await page.keyboard.press("Enter");
    await expectFocusRing(message(page, CANCELLED));
  });

  test("os textos têm contraste nos dois temas", async ({ page }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await publishedEvent(page);
      const theme = page.locator("html[data-theme=dark]");
      await expect(theme).toHaveCount(colorScheme === "dark" ? 1 : 0);
      const expectContrast = async (selector: string) =>
        expect(await lowContrastTexts(page, selector)).toEqual({ checked: true, low: [] });

      await expectContrast("body");
      await cancelButton(page).click();
      await expectContrast("dialog");
      await confirmButton(page).click();
      await expect(message(page, CANCELLED)).toBeVisible();
      await expectContrast("body");
    }
  });
});
