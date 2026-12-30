import { and, eq, isNull, lte } from "drizzle-orm";
import type { Database } from "@/src/infra/persistence/database";
import { simulatedCharges } from "@/src/infra/persistence/schema/simulated-charges";
import type { SettleTicketInput } from "@/src/usecase/ticket/settle-ticket.dto";

const INTERVAL_MS = 500;

/** O Drizzle envolve o erro do banco; a causa diz o que houve, sem a consulta nem os parâmetros. */
function describe(error: unknown): string {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  return cause instanceof Error ? cause.message || cause.name : "erro desconhecido";
}

/** Entrega as respostas do gateway simulado que já venceram, inclusive as de antes de um reinício. */
export class SimulatedPaymentAnswers {
  constructor(
    private readonly db: Database,
    private readonly settle: (answer: SettleTicketInput) => Promise<void>,
  ) {}

  /**
   * Uma passagem. A cobrança é marcada depois da liquidação: se o processo
   * parar entre as duas, a resposta é entregue de novo e ignorada.
   */
  async deliverDue(): Promise<void> {
    const due = await this.db
      .select({ ticketId: simulatedCharges.ticketId, approved: simulatedCharges.approved })
      .from(simulatedCharges)
      .where(and(isNull(simulatedCharges.answeredAt), lte(simulatedCharges.answersAt, new Date())))
      .orderBy(simulatedCharges.answersAt, simulatedCharges.ticketId);

    for (const answer of due) {
      try {
        await this.settle(answer);
        await this.db
          .update(simulatedCharges)
          .set({ answeredAt: new Date() })
          .where(eq(simulatedCharges.ticketId, answer.ticketId));
      } catch (error) {
        // Continua sem marca, e a próxima passagem tenta de novo.
        console.error(`Falha ao liquidar o ingresso ${answer.ticketId}: ${describe(error)}`);
      }
    }
  }

  /** Repete as passagens, uma por vez, até a função devolvida ser chamada. */
  start(intervalMs = INTERVAL_MS): () => void {
    let stopped = false;
    let timer: NodeJS.Timeout | undefined;

    const pass = async () => {
      try {
        await this.deliverDue();
      } catch (error) {
        console.error(`Falha ao buscar as respostas do gateway: ${describe(error)}`);
      }
      if (!stopped) timer = setTimeout(pass, intervalMs);
    };
    void pass();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }
}
