import { expect, test, type Page } from "@playwright/test";
import { ORGANIZER_A } from "../fixtures/accounts";
import { newEventForm, type EventForm } from "../fixtures/events";
import {
  createEvent,
  EVENT_LABELS,
  expectFits,
  fillEvent,
  logIn,
  publishEvent,
} from "./support";

const START_ERROR = "A data de início precisa estar no futuro";
const CAPACITY_ERROR = "A lotação deve ser um número inteiro maior ou igual a 1";
const PRICE_ERROR = "O preço deve ser maior que zero";

/** Mesmo horário de ontem, em São Paulo. */
function yesterday(): string {
  const date = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const text = date.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return text.replace(" ", "T").slice(0, 16);
}

async function expectValues(page: Page, fields: Partial<EventForm>) {
  for (const [field, value] of Object.entries(fields)) {
    await expect(page.getByLabel(EVENT_LABELS[field as keyof EventForm])).toHaveValue(value);
  }
}

async function expectErrors(page: Page, errors: Partial<EventForm>) {
  for (const [field, message] of Object.entries(errors)) {
    await expect(
      page.getByLabel(EVENT_LABELS[field as keyof EventForm]),
    ).toHaveAccessibleDescription(
      field === "startsAt" ? `${message} Horário de Brasília` : message,
    );
  }
  await expect(page.locator(".campo .erro")).toHaveCount(Object.keys(errors).length);
}

const expectStatus = (page: Page, status: string) =>
  expect(page.locator(".selo")).toContainText(status);

const save = (page: Page) => page.getByRole("button", { name: "Salvar alterações" }).click();

test.beforeEach(({ page }) => logIn(page, ORGANIZER_A));

test.describe("criar", () => {
  test("evento válido nasce rascunho e abre a página dele", async ({ page }) => {
    await page.goto("/organizador");
    await page.getByRole("link", { name: "Novo evento" }).click();
    await expect(page).toHaveURL("/organizador/eventos/novo");
    await expectValues(page, { name: "", startsAt: "", location: "", capacity: "", price: "" });

    const event = await createEvent(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(event.name);
    await expectStatus(page, "Rascunho");
    await expect(page.getByRole("button", { name: "Publicar" })).toBeVisible();
    const { name, startsAt, location, capacity, price } = event;
    await expectValues(page, { name, startsAt, location, capacity, price });

    await page.getByRole("banner").getByRole("link", { name: "Meus eventos" }).click();
    const item = page.getByRole("main").getByRole("link").filter({ hasText: name });
    await expect(item).toContainText("sáb., 15 jun. 2030, 21:00");
    await expect(item).toContainText("Rascunho");
    await item.click();
    await expect(page).toHaveURL(event.path);
  });

  test("campos inválidos mostram as mensagens, o foco e os valores digitados", async ({ page }) => {
    await page.goto("/organizador/eventos/novo");
    const typed = { ...newEventForm(), startsAt: "", capacity: "1,5", price: "-10" };
    await fillEvent(page, typed);
    await page.getByRole("button", { name: "Criar evento" }).click();
    await expectErrors(page, {
      startsAt: START_ERROR,
      capacity: CAPACITY_ERROR,
      price: PRICE_ERROR,
    });
    await expect(page.getByLabel("Início")).toBeFocused();
    await expectValues(page, typed);

    const long = {
      name: "a".repeat(121),
      startsAt: yesterday(),
      location: "b".repeat(161),
      capacity: "100001",
      price: "100000,01",
    };
    await fillEvent(page, long);
    await page.getByRole("button", { name: "Criar evento" }).click();
    await expectErrors(page, {
      name: "O nome deve ter no máximo 120 caracteres",
      startsAt: START_ERROR,
      location: "O local deve ter no máximo 160 caracteres",
      capacity: "A lotação deve ser de no máximo 100.000",
      price: "O preço deve ser de no máximo R$ 100.000,00",
    });
    await expect(page.getByLabel("Nome")).toBeFocused();
    await expectValues(page, long);

    await page.goto("/organizador");
    await expect(page.getByText(typed.name)).toHaveCount(0);
  });

  test("os limites são aceitos", async ({ page }) => {
    const highest = await createEvent(page, {
      name: newEventForm().name.padEnd(120, "x"),
      location: "b".repeat(160),
      capacity: "100000",
      price: "100000,00",
    });
    await expectValues(page, {
      name: highest.name,
      location: highest.location,
      capacity: "100000",
      price: "100.000,00",
    });
    await createEvent(page, { capacity: "1", price: "0,01" });
    await expectValues(page, { capacity: "1", price: "0,01" });
  });
});

test.describe("editar", () => {
  test("grava os cinco valores sem mudar o endereço", async ({ page }) => {
    const event = await createEvent(page);
    const changes = {
      name: newEventForm().name,
      startsAt: "2031-01-10T19:30",
      location: "Casa 42",
      capacity: "50",
      price: "1.234,50",
    };
    await fillEvent(page, { ...changes, name: `  ${changes.name}  ` });
    await save(page);

    await expect(page.getByRole("status")).toHaveText("Alterações salvas");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(changes.name);
    await expectValues(page, changes);
    await expect(page).toHaveURL(event.path);
    await page.reload();
    await expectValues(page, changes);
    await expectStatus(page, "Rascunho");
  });

  test("recusa mantém o que foi digitado e não altera o evento", async ({ page }) => {
    const { name, startsAt, location, capacity, price } = await createEvent(page);
    const typed = { name: newEventForm().name, startsAt: yesterday() };
    await fillEvent(page, typed);
    await save(page);
    await expectErrors(page, { startsAt: START_ERROR });
    await expectValues(page, typed);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

    await fillEvent(page, { name: "", startsAt, location: " ", capacity: "0", price: "-1" });
    await save(page);
    await expectErrors(page, {
      name: "Informe o nome",
      location: "Informe o local",
      capacity: CAPACITY_ERROR,
      price: PRICE_ERROR,
    });
    await expect(page.getByLabel("Nome")).toBeFocused();

    await page.reload();
    await expectValues(page, { name, startsAt, location, capacity, price });
  });

  test("página aberta antes da publicação não devolve o evento a rascunho", async ({
    page,
    context,
  }) => {
    const event = await createEvent(page);
    const other = await context.newPage();
    await other.goto(event.path);
    await publishEvent(page);

    const { name } = newEventForm();
    await fillEvent(other, { name });
    await save(other);
    await expect(other.getByText("Alterações salvas")).toBeVisible();
    await other.reload();
    await expectStatus(other, "Publicado");
    await expect(other.getByRole("heading", { level: 1 })).toHaveText(name);
  });
});

test.describe("publicar", () => {
  test("troca o botão pela mensagem e mantém o que não foi salvo", async ({ page }) => {
    const event = await createEvent(page);
    await fillEvent(page, { location: "Ainda não salvo" });
    await publishEvent(page);

    await expectStatus(page, "Publicado");
    await expect(page.getByRole("button", { name: "Publicar" })).toHaveCount(0);
    await expect(page.getByLabel("Local")).toHaveValue("Ainda não salvo");

    await page.reload();
    await expect(page.getByLabel("Local")).toHaveValue(event.location);
    await expectStatus(page, "Publicado");
    await expect(page.getByText("Evento publicado")).toHaveCount(0);
  });
});

test.describe("aparência", () => {
  test("as telas cabem em 320px e 1280px com os maiores textos", async ({ page }) => {
    const event = await createEvent(page, {
      name: newEventForm().name.replaceAll(" ", "").padEnd(120, "M"),
      location: "M".repeat(160),
    });
    for (const path of ["/organizador", "/organizador/eventos/novo", event.path]) {
      await expectFits(page, path);
    }
  });

  test("o formulário funciona só com o teclado", async ({ page }) => {
    await page.goto("/organizador/eventos/novo");
    await page.getByRole("button", { name: "Sair" }).focus();
    const seen: string[] = [];
    // O campo de data tem várias paradas, uma para cada parte da data.
    while (seen.at(-1) !== "Criar evento" && seen.length < 20) {
      await page.keyboard.press("Tab");
      const { label, outline } = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        const { outlineStyle, outlineWidth } = getComputedStyle(element);
        return {
          label: element.getAttribute("name") ?? element.innerText.trim(),
          outline: `${outlineStyle} ${outlineWidth}`,
        };
      });
      if (label !== seen.at(-1)) seen.push(label);
      // Na última parada da data, o anel fica no botão do calendário, dentro do campo.
      const onCalendarButton = label === "startsAt" && outline.startsWith("none");
      if (!onCalendarButton) expect(outline, label).toBe("solid 3px");
    }
    expect(seen).toEqual(["name", "startsAt", "location", "capacity", "price", "Criar evento"]);

    const { name } = newEventForm();
    await fillEvent(page, { ...newEventForm(), name });
    await page.getByLabel("Preço (R$)").press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  });
});
