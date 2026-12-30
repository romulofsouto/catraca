import { createHash } from "node:crypto";
import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { PartnerKey } from "./partner-key.vo";

const VALUE = "chave-secreta";

describe("PartnerKey", () => {
  it("chave e reconhecida pelo hash", () => {
    const key = PartnerKey.parse(VALUE)!;
    expect(key.hash).toBe(createHash("sha256").update(VALUE).digest("hex"));
    expect(key.equals(PartnerKey.parse(VALUE)!)).toBe(true);
    expect(key.equals(PartnerKey.parse(`${VALUE}x`)!)).toBe(false);
  });

  it("chave nao aparece em texto nem em JSON", () => {
    const key = PartnerKey.parse(VALUE)!;
    for (const text of [`${key}`, JSON.stringify({ key }), inspect(key, { showHidden: true })]) {
      expect(text).not.toContain(VALUE);
      expect(text).not.toContain(key.hash);
    }
  });

  it.each([null, ""])("chave ausente ou vazia nao e uma chave: %j", (raw) => {
    expect(PartnerKey.parse(raw)).toBeNull();
  });
});
