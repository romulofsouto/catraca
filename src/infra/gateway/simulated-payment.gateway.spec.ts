import { afterEach, expect, it, vi } from "vitest";
import { getEnv } from "@/src/config/env";
import { CardNumber } from "@/src/domain/ticket/card-number.vo";
import { CARDS } from "@/tests/fixtures/tickets";
import { simulateAnswer } from "./simulated-payment.gateway";

afterEach(() => vi.unstubAllEnvs());

it("gateway segue a tabela de finais", () => {
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/catraca");
  vi.stubEnv("GATEWAY_FAST_DELAY_MS", undefined);
  vi.stubEnv("GATEWAY_SLOW_DELAY_MS", undefined);
  const { gatewayFastDelayMs: fastMs, gatewaySlowDelayMs: slowMs } = getEnv();

  for (const [number, approved, delayMs] of [
    [CARDS.approvedFast, true, 3_000],
    [CARDS.declinedFast, false, 3_000],
    [CARDS.approvedSlow, true, 33_000],
    [CARDS.declinedSlow, false, 33_000],
    [CARDS.other, false, 3_000],
    // Só os 4 últimos dígitos contam.
    ["0001000200030000", false, 3_000],
  ] as const) {
    expect(simulateAnswer(CardNumber.create(number), { fastMs, slowMs }), number).toEqual({
      approved,
      delayMs,
    });
  }
});
