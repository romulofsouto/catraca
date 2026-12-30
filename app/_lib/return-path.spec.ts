import { describe, expect, it } from "vitest";
import { destinationAfterLogin, loginPath, parseReturnPath, withReturnPath } from "./return-path";

const UNSAFE = [
  "https://x",
  "//x",
  "/\\x",
  "/\t/x",
  "/.//x",
  "/%2e%2e//x",
  "javascript:alert(1)",
  "organizador",
  "",
  null,
  undefined,
  ["/a", "/b"],
];

describe("destinationAfterLogin", () => {
  it.each(UNSAFE)("voltar recusa endereco externo: %j", (voltar) => {
    expect(destinationAfterLogin("participant", voltar)).toBe("/");
    expect(destinationAfterLogin("organizer", voltar)).toBe("/organizador");
  });

  it("voltar aceita um caminho do produto para os dois papeis", () => {
    const path = "/eventos/1?a=b#compra";
    expect(destinationAfterLogin("participant", path)).toBe(path);
    expect(destinationAfterLogin("organizer", path)).toBe(path);
  });

  it.each(["/organizador", "/organizador?a=1", "/organizador/eventos/1", "/a/../organizador"])(
    "voltar ignora area do organizador para participante: %s",
    (path) => {
      expect(destinationAfterLogin("participant", path)).toBe("/");
      expect(destinationAfterLogin("organizer", path)).toBe(path.replace("/a/..", ""));
    },
  );

  it.each(["/meus-ingressos", "/meus-ingressos?a=1", "/a/../meus-ingressos"])(
    "voltar ignora a pagina de participantes para organizador: %s",
    (path) => {
      expect(destinationAfterLogin("organizer", path)).toBe("/organizador");
      expect(destinationAfterLogin("participant", path)).toBe(path.replace("/a/..", ""));
    },
  );

  it("um caminho que so comeca igual nao e da area do outro papel", () => {
    expect(destinationAfterLogin("participant", "/organizadores")).toBe("/organizadores");
    expect(destinationAfterLogin("organizer", "/meus-ingressos-x")).toBe("/meus-ingressos-x");
  });
});

describe("enderecos com voltar", () => {
  it("mantem as barras legiveis e codifica o resto", () => {
    expect(loginPath("/organizador")).toBe("/entrar?voltar=/organizador");
    expect(withReturnPath("/criar-conta", "/a?b=c&d=e")).toBe("/criar-conta?voltar=/a%3Fb%3Dc%26d%3De");
    expect(withReturnPath("/criar-conta", null)).toBe("/criar-conta");
  });

  it("devolve nulo para valor inseguro", () => {
    expect(parseReturnPath("//x")).toBeNull();
  });
});
