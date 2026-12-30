import { describe, expect, it } from "vitest";
import { formatPrice, parsePrice, toPriceText } from "./money";

describe("parsePrice", () => {
  it.each([
    ["100", 10_000],
    ["100,00", 10_000],
    ["100.00", 10_000],
    ["1.234,50", 123_450],
    ["1.234", 123_400],
    ["1.234.567", 123_456_700],
    ["0,01", 1],
    ["19,9", 1_990],
    [" 0.29 ", 29],
    ["0", 0],
  ])("preco le os quatro formatos: %j", (raw, cents) => {
    expect(parsePrice(raw)).toBe(cents);
  });

  it.each(["1,234", "-1", "abc", "", " ", "1,234.50", "12.34,50", "0.234", "1.234.5", "R$ 10", "1e3", ",50"])(
    "recusa os demais: %j",
    (raw) => {
      expect(parsePrice(raw)).toBeNaN();
    },
  );
});

describe("exibição", () => {
  it("usa espaco comum, milhar e duas casas", () => {
    expect(formatPrice(100_000)).toBe("R$ 1.000,00");
    expect(formatPrice(1)).toBe("R$ 0,01");
    expect(toPriceText(10_000_000)).toBe("100.000,00");
  });
});
