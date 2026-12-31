import { describe, expect, it } from "vitest";
import { toDashboardFigures } from "./dashboard";

const ZEROS = {
  confirmed: 0,
  pending: 0,
  checkedIn: 0,
  availableSeats: 0,
  revenueCents: 0,
  refunded: 0,
};

const revenue = (revenueCents: number) => toDashboardFigures({ ...ZEROS, revenueCents })[4];

describe("toDashboardFigures", () => {
  it("rotulos exatos, na ordem, com os valores formatados", () => {
    const figures = toDashboardFigures({
      confirmed: 10,
      pending: 2,
      checkedIn: 3,
      availableSeats: 99_990,
      revenueCents: 100_000,
      refunded: 1_000,
    });
    expect(figures).toEqual([
      { label: "Confirmados", value: "10", long: false },
      { label: "Pendentes", value: "2", long: false },
      { label: "Check-ins", value: "3", long: false },
      { label: "Vagas disponíveis", value: "99.990", long: false },
      { label: "Receita", value: "R$ 1.000,00", long: true },
      { label: "Estornados", value: "1.000", long: false },
    ]);
  });

  it("zeros", () => {
    expect(toDashboardFigures(ZEROS).map(({ value }) => value)).toEqual([
      "0",
      "0",
      "0",
      "0",
      "R$ 0,00",
      "0",
    ]);
  });

  it("so acima de 9 caracteres o valor e longo", () => {
    expect(revenue(99_999)).toEqual({ label: "Receita", value: "R$ 999,99", long: false });
    expect(revenue(1_000_000_000_000)).toMatchObject({
      value: "R$ 10.000.000.000,00",
      long: true,
    });
  });
});
