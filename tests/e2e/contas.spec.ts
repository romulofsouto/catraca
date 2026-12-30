import { expect, test } from "@playwright/test";
import { newEmail, ORGANIZER_A, PARTICIPANT, SEED_PASSWORD } from "../fixtures/accounts";
import { fillLogin, fillSignUp, logIn } from "./support";

test.describe("criar conta", () => {
  test("ciclo completo: criar, sair e entrar de novo", async ({ page }) => {
    const person = { name: "Bia Nunes", email: newEmail(), password: "12345678" };
    const header = page.getByRole("banner");

    await page.goto("/criar-conta");
    await fillSignUp(page, person);
    await expect(page).toHaveURL("/");
    await expect(header.getByText(person.name)).toBeVisible();
    await expect(header.getByRole("link", { name: "Meus eventos" })).toHaveCount(0);

    await header.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL("/");
    await header.getByRole("link", { name: "Entrar" }).click();
    await fillLogin(page, person.email, person.password);
    await expect(header.getByText(person.name)).toBeVisible();

    await page.goto("/organizador");
    await expect(page.getByText("Acesso restrito a organizadores")).toBeVisible();
  });

  test("e-mail cadastrado em outra caixa é recusado e os valores ficam", async ({ page }) => {
    await page.goto("/criar-conta");
    await fillSignUp(page, {
      name: "Outra Ana",
      email: "PARTICIPANTE@Catraca.Test",
      password: "12345678",
    });

    const email = page.getByLabel("E-mail");
    await expect(email).toHaveAccessibleDescription("Este e-mail já está cadastrado");
    await expect(email).toHaveValue("PARTICIPANTE@Catraca.Test");
    await expect(email).toBeFocused();
    await expect(page.getByLabel("Nome")).toHaveValue("Outra Ana");
    await expect(page.getByLabel("Senha")).toHaveValue("");
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
  });

  test("campos inválidos mostram os três erros e o foco vai ao nome", async ({ page }) => {
    await page.goto("/criar-conta");
    await fillSignUp(page, { name: "  ", email: "ana@", password: "1234567" });

    await expect(page.getByLabel("Nome")).toHaveAccessibleDescription("Informe o nome");
    await expect(page.getByLabel("E-mail")).toHaveAccessibleDescription(
      "Informe um e-mail válido",
    );
    await expect(page.getByLabel("Senha")).toHaveAccessibleDescription(
      /A senha deve ter de 8 a 72 caracteres/,
    );
    await expect(page.getByLabel("Nome")).toBeFocused();
  });

  test("senha com 73 caracteres é recusada", async ({ page }) => {
    await page.goto("/criar-conta");
    await fillSignUp(page, { name: "Bia", email: newEmail(), password: "a".repeat(73) });
    await expect(page.getByText("A senha deve ter de 8 a 72 caracteres")).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
  });
});

test.describe("entrar", () => {
  test("participante vai para a vitrine com o cookie de sessão certo", async ({
    page,
    context,
  }) => {
    await page.goto("/entrar");
    const response = page.waitForResponse((item) => item.request().method() === "POST");
    await fillLogin(page, PARTICIPANT.email);

    const setCookie = (await (await response).headerValue("set-cookie")) ?? "";
    expect(setCookie).toMatch(/^catraca_session=/);
    expect(setCookie).toMatch(/; Max-Age=604800(;|$)/);
    expect(setCookie).toMatch(/; HttpOnly(;|$)/);
    expect(setCookie).toMatch(/; SameSite=lax(;|$)/i);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("banner").getByText(PARTICIPANT.name)).toBeVisible();
    expect(await context.cookies()).toHaveLength(1);
  });

  test("organizador vai para a área do organizador", async ({ page }) => {
    await page.goto("/entrar");
    await fillLogin(page, ORGANIZER_A.email);
    await expect(page).toHaveURL("/organizador");
    await expect(page.getByRole("banner").getByText(ORGANIZER_A.name)).toBeVisible();
  });

  test("senha errada e e-mail desconhecido dão a mesma resposta", async ({ page }) => {
    const attempts = [
      { email: PARTICIPANT.email, password: "senha-errada" },
      { email: newEmail(), password: SEED_PASSWORD },
      { email: "", password: "" },
    ];
    const screens = [];
    for (const { email, password } of attempts) {
      await page.goto("/entrar");
      await fillLogin(page, email, password);
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(
        "E-mail ou senha inválidos",
      );
      await expect(page.getByLabel("E-mail")).toHaveValue(email);
      await expect(page.getByLabel("Senha")).toHaveValue("");
      await expect(page.getByLabel("Senha")).toBeFocused();
      screens.push(await page.getByRole("main").innerText());
    }
    expect(new Set(screens).size).toBe(1);
  });

  test("durante o envio o botão fica desabilitado", async ({ page }) => {
    await page.goto("/entrar");
    await page.route("**/entrar", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });
    await fillLogin(page, PARTICIPANT.email, "senha-errada");
    await expect(page.getByRole("button", { name: "Entrando…" })).toBeDisabled();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });

  test("quem já entrou não vê as telas de conta", async ({ page }) => {
    await logIn(page, ORGANIZER_A);
    for (const path of ["/entrar", "/criar-conta"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/organizador");
    }
  });
});

test.describe("sair", () => {
  test("volta à vitrine e a cópia do cookie deixa de valer", async ({ page, context, request }) => {
    await logIn(page, PARTICIPANT);
    const [cookie] = await context.cookies();

    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
    await expect(page).toHaveURL("/");
    expect(await context.cookies()).toHaveLength(0);

    const response = await request.get("/entrar", {
      headers: { cookie: `catraca_session=${cookie.value}` },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
    expect(await response.text()).not.toContain(PARTICIPANT.name);
  });
});
