import type { CardNumber } from "@/src/domain/ticket/card-number.vo";
import type { PaymentGateway } from "@/src/domain/ticket/payment.gateway";
import type { Ticket } from "@/src/domain/ticket/ticket.entity";
import type { Database } from "@/src/infra/persistence/database";
import { simulatedCharges } from "@/src/infra/persistence/schema/simulated-charges";
import { currentDatabase } from "@/src/infra/persistence/transaction-context";

export type GatewayDelays = { fastMs: number; slowMs: number };

type Answer = { approved: boolean; speed: "fast" | "slow" };

const ANSWERS: Record<string, Answer> = {
  "0001": { approved: true, speed: "fast" },
  "0002": { approved: false, speed: "fast" },
  "0003": { approved: true, speed: "slow" },
  "0004": { approved: false, speed: "slow" },
};
const OTHER: Answer = { approved: false, speed: "fast" };

/** Resultado e demora de cada final de cartão, pela tabela do PRD. */
export function simulateAnswer(
  card: CardNumber,
  delays: GatewayDelays,
): { approved: boolean; delayMs: number } {
  const { approved, speed } = ANSWERS[card.lastFour] ?? OTHER;
  return { approved, delayMs: speed === "slow" ? delays.slowMs : delays.fastMs };
}

/**
 * Guarda a resposta no banco, na mesma transação do ingresso. Quem a entrega
 * quando chega a hora é `SimulatedPaymentAnswers`.
 */
export class SimulatedPaymentGateway implements PaymentGateway {
  constructor(
    private readonly db: Database,
    private readonly delays: GatewayDelays,
  ) {}

  async requestCharge(ticket: Ticket, card: CardNumber): Promise<void> {
    const { approved, delayMs } = simulateAnswer(card, this.delays);
    await currentDatabase(this.db)
      .insert(simulatedCharges)
      .values({
        ticketId: ticket.id,
        approved,
        answersAt: new Date(ticket.purchasedAt.getTime() + delayMs),
      });
  }
}
