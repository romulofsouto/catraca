import { expect, test, type Browser, type Page } from "@playwright/test";
import { ORGANIZER_A, ORGANIZER_B, PARTICIPANT } from "../fixtures/accounts";
import { newPurchaseBody, partnerHeaders } from "../fixtures/partner";
import { CARDS } from "../fixtures/tickets";
import {
  buyAsPartner,
  buyConfirmed,
  buyOnShowcase,
  cancelEvent,
  captureAction,
  checkIn,
  checkInSection,
  createEvent,
  EVENT_LABELS,
  expectNoOverflow,
  expectTicketStatus,
  fillEvent,
  logIn,
  lowContrastTexts,
  publishEvent,
  query,
  sessionOf,
  ticketsOf,
} from "./support";

const LABELS = [
  "Confirmados",
  "Pendentes",
  "Check-ins",
  "Vagas disponíveis",
  "Receita",
  "Estornados",
];

const save = (page: Page) => page.getByRole("button", { name: "Salvar alterações" }).click();
const panel = (page: Page) => page.getByRole("region", { name: "Painel" });
const codeField = (page: Page) => page.getByLabel("Código do ingresso");

/** Confere os 6 números, na ordem da tela: rótulo seguido do valor. */
async function expectFigures(page: Page, values: string[], timeout?: number) {
  const texts = LABELS.map((label, index) => `${label}${values[index]}`);
  await expect(panel(page).locator(".num")).toHaveText(texts, { timeout });
}

/** Marca a página; a marca some se ela for recarregada. */
async function watchReload(page: Page) {
  await page.evaluate(() => (document.documentElement.dataset.mesmaPagina = "sim"));
  return () => expect(page.locator("html[data-mesma-pagina]")).toHaveCount(1);
}

async function publishedEvent(page: Page, changes: Parameters<typeof createEvent>[1] = {}) {
  const event = await createEvent(page, changes);
  await publishEvent(page);
  return event;
}

async function participantPage(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, PARTICIPANT);
  return page;
}

/** Quatro ingressos: um da vitrine, já conferido, e três da API: confirmado, recusado e pendente. */
async function mixedEvent(page: Page, browser: Browser) {
  const event = await publishedEvent(page);
  const admittedCode = await buyOnShowcase(await participantPage(browser), event.id);
  const [{ id }] = await ticketsOf(event.id);
  await expectTicketStatus(id, "confirmed");
  await page.goto(event.path);
  await checkIn(page, admittedCode, "Entrada liberada");
  const confirmed = await buyConfirmed(event.id, page.request);
  const declined = await buyAsPartner(event.id, page.request, CARDS.declinedFast);
  await expectTicketStatus(declined.ticketId, "declined");
  await buyAsPartner(event.id, page.request, CARDS.approvedSlow);
  await page.reload();
  return { event, admittedCode, confirmed, declined };
}

test.beforeEach(({ page }) => logIn(page, ORGANIZER_A));

test.describe("números", () => {
  test("um rascunho e um evento sem vendas mostram zeros", async ({ page }) => {
    await createEvent(page);
    const empty = ["0", "0", "0", "100", "R$ 0,00", "0"];
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText("Painel");
    await expect(panel(page).getByRole("paragraph")).toHaveText(
      "Recarregue a página para atualizar.",
    );
    await expectFigures(page, empty);
    await publishEvent(page);
    await expectFigures(page, empty);
  });

  test("os dois canais contam juntos, e um recusado não conta", async ({ page, browser }) => {
    test.setTimeout(60_000);
    await mixedEvent(page, browser);
    await expectFigures(page, ["2", "1", "1", "97", "R$ 200,00", "0"]);
  });

  test("vagas iguais às da API de parceiros", async ({ page }) => {
    const event = await publishedEvent(page);
    await buyConfirmed(event.id, page.request);
    await buyAsPartner(event.id, page.request, CARDS.approvedSlow);
    await page.reload();
    await expectFigures(page, ["1", "1", "0", "98", "R$ 100,00", "0"]);
    const response = await page.request.get("/api/partner/events", { headers: partnerHeaders() });
    const events = (await response.json()) as { id: string; availableSeats: number }[];
    expect(events.find(({ id }) => id === event.id)?.availableSeats).toBe(98);
  });
});

test.describe("edição", () => {
  test("a lotação muda as vagas pela mesma diferença, ao salvar", async ({ page }) => {
    const event = await publishedEvent(page, { capacity: "87", price: "123,45" });
    await buyConfirmed(event.id, page.request);
    await page.goto(event.path);
    await expectFigures(page, ["1", "0", "0", "86", "R$ 123,45", "0"]);
    const expectSamePage = await watchReload(page);
    for (const [capacity, seats] of [
      ["97", "96"],
      ["1", "0"],
    ]) {
      await fillEvent(page, { capacity });
      await save(page);
      await expectFigures(page, ["1", "0", "0", seats, "R$ 123,45", "0"]);
    }
    await expectSamePage();

    // Duas vagas ocupadas: a lotação 1 é recusada e nenhum número muda.
    await fillEvent(page, { capacity: "87" });
    await save(page);
    await expectFigures(page, ["1", "0", "0", "86", "R$ 123,45", "0"]);
    await buyConfirmed(event.id, page.request);
    await page.reload();
    await fillEvent(page, { capacity: "1" });
    await save(page);
    await expect(page.getByLabel(EVENT_LABELS.capacity)).toHaveAccessibleDescription(
      "A lotação não pode ser menor que as vagas ocupadas (2)",
    );
    await expectFigures(page, ["2", "0", "0", "85", "R$ 246,90", "0"]);
  });

  test("a receita usa o preço de cada compra", async ({ page, browser }) => {
    test.setTimeout(60_000);
    const event = await publishedEvent(page);
    await buyOnShowcase(await participantPage(browser), event.id);
    await buyConfirmed(event.id, page.request);
    const [{ id }] = await ticketsOf(event.id);
    await expectTicketStatus(id, "confirmed");
    await fillEvent(page, { price: "150,00" });
    await save(page);
    await expectFigures(page, ["2", "0", "0", "98", "R$ 200,00", "0"]);
    await buyConfirmed(event.id, page.request);
    await page.reload();
    await expectFigures(page, ["3", "0", "0", "97", "R$ 350,00", "0"]);
  });
});

test.describe("pagamento", () => {
  test("um cartão lento conta como pendente até ser recusado", async ({ page, browser }) => {
    test.setTimeout(60_000);
    const event = await publishedEvent(page);
    const before = ["0", "0", "0", "100", "R$ 0,00", "0"];
    await expectFigures(page, before);
    await buyOnShowcase(await participantPage(browser), event.id, CARDS.declinedSlow);
    await page.reload();
    await expectFigures(page, ["0", "1", "0", "99", "R$ 0,00", "0"]);
    const [{ id }] = await ticketsOf(event.id);
    await expectTicketStatus(id, "declined", 20_000);
    await page.reload();
    await expectFigures(page, before);
  });

  test("30 compras simultâneas em 5 vagas", async ({ page }) => {
    const event = await publishedEvent(page, { capacity: "5" });
    const statuses = await Promise.all(
      Array.from({ length: 30 }, async () => {
        const response = await page.request.post(`/api/partner/events/${event.id}/purchases`, {
          headers: partnerHeaders(),
          data: newPurchaseBody(),
        });
        return response.status();
      }),
    );
    expect(statuses.filter((status) => status === 202)).toHaveLength(5);
    expect(statuses.filter((status) => status === 409)).toHaveLength(25);
    await expect(async () => {
      await page.reload();
      await expectFigures(page, ["5", "0", "0", "0", "R$ 500,00", "0"], 500);
    }).toPass({ timeout: 10_000 });
  });
});

test.describe("check-in", () => {
  test("uma entrada muda o número na hora, sem perder a resposta nem a edição", async ({
    page,
  }) => {
    const event = await publishedEvent(page, { capacity: "87", price: "123,45" });
    const { code } = await buyConfirmed(event.id, page.request);
    await page.goto(event.path);
    await expectFigures(page, ["1", "0", "0", "86", "R$ 123,45", "0"]);
    const typed = {
      name: "Outro nome",
      startsAt: "2031-01-02T20:30",
      location: "Outro lugar",
      capacity: "90",
      price: "50,00",
    };
    await fillEvent(page, typed);
    const expectSamePage = await watchReload(page);

    // Uma entrada, e depois uma recusa, que não muda nada.
    for (const message of ["Entrada liberada", "Ingresso já utilizado"]) {
      await checkIn(page, code, message);
      await expectFigures(page, ["1", "0", "1", "86", "R$ 123,45", "0"]);
      await expect(codeField(page)).toBeFocused();
      await expect(codeField(page)).toHaveValue("");
      for (const [field, value] of Object.entries(typed)) {
        await expect(page.getByLabel(EVENT_LABELS[field as keyof typeof typed])).toHaveValue(value);
      }
    }
    await expectSamePage();
  });

  test("a entrada fica depois de recarregar, e as recusas não mudam nada", async ({
    page,
    browser,
  }) => {
    test.setTimeout(60_000);
    const { admittedCode, confirmed, declined } = await mixedEvent(page, browser);
    // Só este número: a resposta do cartão lento pode mudar os outros durante o teste.
    const checkIns = panel(page).locator(".num").nth(2);
    for (const [code, message] of [
      [admittedCode, "Ingresso já utilizado"],
      [declined.code, "Ingresso não confirmado"],
      ["ZZZZZZZZ", "Ingresso inválido para este evento"],
    ]) {
      await checkIn(page, code, message);
      await page.reload();
      await expect(checkIns).toHaveText("Check-ins1");
    }
    await checkIn(page, confirmed.code, "Entrada liberada");
    await expect(checkIns).toHaveText("Check-ins2");
    await page.reload();
    await expect(checkIns).toHaveText("Check-ins2");
  });
});

test.describe("cancelamento", () => {
  test("só os estornados ficam, também depois da resposta do cartão lento", async ({ page }) => {
    test.setTimeout(60_000);
    const event = await publishedEvent(page);
    const { code } = await buyConfirmed(event.id, page.request);
    await checkIn(page, code, "Entrada liberada");
    const { ticketId } = await buyAsPartner(event.id, page.request, CARDS.approvedSlow);
    await page.reload();
    await expectFigures(page, ["1", "1", "1", "98", "R$ 100,00", "0"]);
    const expectSamePage = await watchReload(page);
    await cancelEvent(page);
    const final = ["0", "0", "0", "0", "R$ 0,00", "1"];
    await expectFigures(page, final);
    await expectSamePage();

    // A resposta do gateway chega depois e não muda nada.
    await expect
      .poll(
        async () => {
          const [charge] = await query<{ answered_at: Date | null }>(
            "select answered_at from simulated_charges where ticket_id = $1",
            [ticketId],
          );
          return charge.answered_at;
        },
        { timeout: 20_000 },
      )
      .not.toBeNull();
    await page.reload();
    await expectFigures(page, final);
  });
});

test.describe("acesso", () => {
  test("visitante, participante e outro organizador não recebem nenhum número", async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(60_000);
    const event = await publishedEvent(page, { capacity: "87", price: "123,45" });
    await buyConfirmed(event.id, page.request);
    await page.goto(event.path);
    await fillEvent(page, { capacity: "90" });
    const edit = await captureAction(page, event.path, () => save(page));

    const expectNoFigure = (body: string) => {
      for (const text of ["Confirmados", "Vagas disponíveis", "Receita", "123,45"]) {
        expect(body).not.toContain(text);
      }
    };
    const open = async (cookie: string) => {
      const response = await request.get(event.path, { headers: { cookie }, maxRedirects: 0 });
      const body = await response.text();
      expectNoFigure(body);
      return { response, body };
    };

    const visitor = await open("");
    expect(visitor.response.status()).toBe(307);
    expect(decodeURIComponent(visitor.response.headers().location)).toBe(
      `/entrar?voltar=${event.path}`,
    );
    const participant = await open(await sessionOf(browser, PARTICIPANT));
    expect(participant.response.status()).toBe(403);
    expect(participant.body).toContain("Acesso restrito a organizadores");
    const cookie = await sessionOf(browser, ORGANIZER_B);
    const other = await open(cookie);
    expect(other.response.status()).toBe(404);
    expect(other.body).toContain("Evento não encontrado");
    expect(other.body).not.toContain(event.name);

    const action = await request.post(edit.url, {
      data: edit.data,
      headers: { ...edit.headers, cookie },
    });
    expect(action.status()).toBe(404);
    expectNoFigure(await action.text());

    const showcase = await request.get(`/eventos/${event.id}`);
    expect(showcase.status()).toBe(200);
    const body = await showcase.text();
    for (const text of ["Confirmados", "Vagas disponíveis", "Receita"]) {
      expect(body).not.toContain(text);
    }
  });
});

test.describe("aparência", () => {
  /** Cada rótulo e cada valor inteiro dentro da própria caixa, e a ordem da página em 320px. */
  async function expectFits(page: Page, width: number, label: string) {
    await expectNoOverflow(page, width, label);
    const outside = await panel(page).evaluate((section) =>
      [...section.querySelectorAll(".num")].flatMap((box) => {
        const limit = box.getBoundingClientRect();
        return [...box.children]
          .filter((text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            const { left, right, top, bottom } = range.getBoundingClientRect();
            return (
              left < limit.left || right > limit.right || top < limit.top || bottom > limit.bottom
            );
          })
          .map((text) => text.textContent);
      }),
    );
    expect(outside, `${label} em ${width}px`).toEqual([]);
    if (width > 320) return;
    const boxes = [
      checkInSection(page),
      panel(page),
      page.locator("form.cartao", { hasText: "Dados do evento" }),
    ].map(async (part) => (await part.boundingBox())!);
    const [door, figures, form] = await Promise.all(boxes);
    expect(door.y + door.height).toBeLessThan(figures.y);
    expect(figures.y + figures.height).toBeLessThan(form.y);
  }

  /** Vende direto no banco, porque a tela levaria tempo demais. Cada teste usa outro prefixo. */
  const sell = (eventId: string, prefix: string, count: number, priceCents: number) =>
    query(
      `insert into tickets
         (id, event_id, code, channel, buyer_email, status, price_paid_cents, purchased_at)
       select gen_random_uuid(), $1, $2 || upper(lpad(to_hex(n), 5, '0')), 'partner',
         'ana@exemplo.com', 'confirmed', $4, now()
       from generate_series(1, $3::int) as n`,
      [eventId, prefix, count, priceCents],
    );

  test("rótulos e valores cabem em 320px e 1280px", async ({ page }) => {
    test.setTimeout(60_000);
    const event = await publishedEvent(page, { capacity: "100000" });
    const expectRevenue = async (value: string) => {
      await page.reload();
      await expect(panel(page).locator(".num b").nth(4)).toHaveText(value);
      for (const width of [320, 375, 640, 960, 1280]) await expectFits(page, width, value);
    };
    await expectRevenue("R$ 0,00");
    // O maior valor que ainda divide a linha.
    await sell(event.id, "ZZX", 1, 99_999);
    await expectRevenue("R$ 999,99");
    await sell(event.id, "ZZY", 9, 10_000_000);
    await expectRevenue("R$ 900.999,99");
  });

  test("a maior receita possível cabe em 320px e 1280px", async ({ page }) => {
    test.setTimeout(60_000);
    const event = await publishedEvent(page, { capacity: "100000" });
    await sell(event.id, "ZZZ", 100_000, 10_000_000);
    await page.reload();
    await expectFigures(page, ["100.000", "0", "0", "0", "R$ 10.000.000.000,00", "0"]);
    for (const width of [320, 375, 640, 960, 1280]) await expectFits(page, width, "a maior");
  });

  test("os textos têm contraste nos dois temas", async ({ page }) => {
    const event = await publishedEvent(page);
    await buyConfirmed(event.id, page.request);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(event.path);
      await expect(page.locator("html[data-theme=dark]")).toHaveCount(
        colorScheme === "dark" ? 1 : 0,
      );
      await expect(panel(page)).toBeVisible();
      const texts = await lowContrastTexts(page, "section:has(> .painel)");
      expect(texts).toEqual({ checked: true, low: [] });
    }
  });
});
