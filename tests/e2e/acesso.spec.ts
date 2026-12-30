import { expect, test, type Page } from "@playwright/test";
import { ORGANIZER_A, ORGANIZER_B, PARTICIPANT } from "../fixtures/accounts";
import { fillLogin, logIn } from "./support";

const ORGANIZER_DATA = [ORGANIZER_A, ORGANIZER_B].flatMap(({ name, email }) => [name, email]);

test("a aplicação está saudável", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test.describe("área do organizador", () => {
  for (const [label, cookie] of [
    ["visitante", ""],
    ["cookie nunca emitido", `catraca_session=${"a".repeat(43)}`],
    ["cookie mal formado", "catraca_session=x"],
  ]) {
    test(`${label} é levado ao login, sem dados`, async ({ request }) => {
      const response = await request.get("/organizador", {
        headers: cookie ? { cookie } : {},
        maxRedirects: 0,
      });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toBe("/entrar?voltar=/organizador");
      const body = await response.text();
      for (const value of ORGANIZER_DATA) expect(body).not.toContain(value);
    });
  }

  test("participante recebe 403, sem dados", async ({ page }) => {
    await logIn(page, PARTICIPANT);
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Meus eventos" }),
    ).toHaveCount(0);

    const response = await page.goto("/organizador");
    expect(response?.status()).toBe(403);
    const body = (await response?.text()) ?? "";
    for (const value of ORGANIZER_DATA) expect(body).not.toContain(value);
    await expect(
      page.getByRole("heading", { name: "Acesso restrito a organizadores" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Ver eventos à venda" }).click();
    await expect(page).toHaveURL("/");
  });

  test("organizador é admitido", async ({ page }) => {
    await logIn(page, ORGANIZER_A);
    const response = await page.goto("/organizador");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Meus eventos" })).toBeVisible();
  });
});

test.describe("volta à página que exigiu login", () => {
  test("organizador volta à área do organizador", async ({ page }) => {
    await page.goto("/organizador");
    await expect(page).toHaveURL("/entrar?voltar=/organizador");
    await fillLogin(page, ORGANIZER_A.email);
    await expect(page).toHaveURL("/organizador");
  });

  test("participante vai para a vitrine", async ({ page }) => {
    await page.goto("/organizador");
    await fillLogin(page, PARTICIPANT.email);
    await expect(page.getByRole("banner").getByText(PARTICIPANT.name)).toBeVisible();
    await expect(page).toHaveURL("/");
  });

  test("endereço externo é ignorado", async ({ page }) => {
    await page.goto("/entrar?voltar=https://example.com");
    await fillLogin(page, PARTICIPANT.email);
    await expect(page.getByRole("banner").getByText(PARTICIPANT.name)).toBeVisible();
    await expect(page).toHaveURL("/");
  });

  test("o destino passa do login para o cadastro", async ({ page }) => {
    await page.goto("/entrar?voltar=/organizador");
    await page.getByRole("main").getByRole("link", { name: "Criar conta" }).click();
    await expect(page).toHaveURL("/criar-conta?voltar=/organizador");
  });
});

test.describe("aparência", () => {
  async function expectFits(page: Page, path: string) {
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, `${path} em ${width}px`).toBeLessThanOrEqual(client);

      for (const control of await page.locator("a, button, input:not([type=hidden])").all()) {
        const box = await control.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
    }
  }

  test("as páginas públicas cabem em 320px e 1280px", async ({ page }) => {
    for (const path of ["/", "/entrar", "/criar-conta"]) await expectFits(page, path);
  });

  test("a área do organizador cabe em 320px e 1280px", async ({ page }) => {
    await logIn(page, ORGANIZER_A);
    await expectFits(page, "/organizador");
  });

  test("a tela de entrar funciona só com o teclado", async ({ page }) => {
    await page.goto("/entrar");
    const order = ["Catraca", "Entrar", "Criar conta", "email", "password", "Entrar", "Criar conta"];
    for (const expected of order) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        const { outlineStyle, outlineWidth } = getComputedStyle(element);
        return {
          label: element.getAttribute("name") ?? element.innerText.trim(),
          outline: `${outlineStyle} ${outlineWidth}`,
        };
      });
      expect(focused).toEqual({ label: expected, outline: "solid 3px" });
    }
  });

  test("o tema segue o sistema e as fontes vêm do aplicativo", async ({ browser }) => {
    for (const [colorScheme, background] of [
      ["light", "rgb(243, 244, 240)"],
      ["dark", "rgb(16, 18, 22)"],
    ] as const) {
      const page = await browser.newPage({ colorScheme });
      const hosts = new Set<string>();
      page.on("request", (request) => hosts.add(new URL(request.url()).host));
      await page.goto("/entrar");
      await expect(page.locator("body")).toHaveCSS("background-color", background);
      const loaded = await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts]
          .filter((font) => font.status === "loaded")
          .map((font) => font.family.replaceAll('"', ""));
      });
      expect(loaded).toEqual(
        expect.arrayContaining(["Atkinson Hyperlegible", "Bricolage Grotesque"]),
      );
      expect(hosts.size).toBe(1);
      await page.close();
    }
  });

  test("o tema escuro continua depois de entrar, do 403 e de sair", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const expectDark = () => expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await logIn(page, PARTICIPANT);
    await expectDark();
    await page.goto("/organizador");
    await expect(page.getByText("Acesso restrito a organizadores")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expectDark();
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
    await expectDark();
  });
});
