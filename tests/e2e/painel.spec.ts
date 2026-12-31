import { expect, test, type Browser, type Page } from "@playwright/test";
import { ORGANIZER_A, PARTICIPANT } from "../fixtures/accounts";
import { CARDS } from "../fixtures/tickets";
import {
  buyAsPartner,
  buyConfirmed,
  buyOnShowcase,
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
