import { describe, expect, it } from "vitest";
import { ScryptPasswordHasherGateway } from "./scrypt-password-hasher.gateway";

const hasher = new ScryptPasswordHasherGateway();

describe("ScryptPasswordHasherGateway", () => {
  it("confere a senha certa e recusa a errada", async () => {
    const hash = await hasher.hash("catraca123");
    expect(hash).not.toContain("catraca123");
    await expect(hasher.verify("catraca123", hash)).resolves.toBe(true);
    await expect(hasher.verify("catraca124", hash)).resolves.toBe(false);
  });

  it("usa um salt diferente por senha", async () => {
    expect(await hasher.hash("catraca123")).not.toBe(await hasher.hash("catraca123"));
  });

  it("sem hash, recusa depois de fazer o mesmo trabalho", async () => {
    await expect(hasher.verify("catraca123", null)).resolves.toBe(false);
  });
});
