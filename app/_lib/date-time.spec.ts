import { describe, expect, it } from "vitest";
import {
  formatCardDate,
  formatDateTime,
  parseLocalDateTime,
  toLocalDateTime,
  toOffsetDateTime,
} from "./date-time";

describe("parseLocalDateTime", () => {
  it("data digitada e lida como horario de Sao Paulo", () => {
    expect(parseLocalDateTime("2030-06-15T21:00")).toEqual(new Date("2030-06-16T00:00:00Z"));
    expect(parseLocalDateTime("2030-06-15T21:00:30")).toEqual(new Date("2030-06-16T00:00:30Z"));
  });

  it("usa as regras de horario de verao de cada data", () => {
    expect(parseLocalDateTime("2018-01-15T21:00")).toEqual(new Date("2018-01-15T23:00:00Z"));
    // O horário de verão terminou à meia-noite de 18 de fevereiro de 2018.
    expect(parseLocalDateTime("2018-02-18T00:30")).toEqual(new Date("2018-02-18T03:30:00Z"));
    expect(parseLocalDateTime("2018-02-17T22:30")).toEqual(new Date("2018-02-18T00:30:00Z"));
  });

  it.each([
    "2030-02-30T10:00",
    "2030-13-01T10:00",
    "2030-06-15T24:00",
    "2030-06-15T21:60",
    "2030-06-15",
    "2030-06-15 21:00",
    "2030-06-15T21:00Z",
    "2030-06-15T21:00:00.5",
    "15/06/2030 21:00",
    "12030-06-15T21:00",
    "9999-12-31T23:59",
    "",
  ])("data inexistente no calendario e recusada: %j", (raw) => {
    expect(parseLocalDateTime(raw).getTime()).toBeNaN();
  });
});

describe("exibição", () => {
  const date = new Date("2027-01-17T00:00:00Z");

  it("mostra a data completa e a do cartao", () => {
    expect(formatDateTime(date)).toBe("sáb., 16 jan. 2027, 21:00");
    expect(formatDateTime(new Date("2030-06-05T03:05:00Z"))).toBe("qua., 5 jun. 2030, 00:05");
    expect(formatCardDate(date)).toEqual({ day: "16", month: "jan", time: "sáb., 21:00" });
  });

  it("devolve ao campo o mesmo valor que foi lido", () => {
    for (const raw of ["2030-06-15T21:00", "2030-06-15T00:00", "2030-06-15T21:00:30"]) {
      expect(toLocalDateTime(parseLocalDateTime(raw))).toBe(raw);
    }
  });
});

describe("toOffsetDateTime", () => {
  it("data sai com o deslocamento de Sao Paulo", () => {
    const format = (raw: string) => toOffsetDateTime(new Date(raw));
    expect(format("2030-06-16T00:00:00Z")).toBe("2030-06-15T21:00:00-03:00");
    expect(format("2030-06-16T00:00:30.999Z")).toBe("2030-06-15T21:00:30-03:00");
    // Horário de verão, extinto depois deste.
    expect(format("2019-01-15T23:00:00Z")).toBe("2019-01-15T21:00:00-02:00");
  });
});
