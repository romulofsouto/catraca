import type { EventId } from "@/src/domain/event/event-id.vo";
import type { TicketCode } from "./ticket-code.vo";
import type { TicketId } from "./ticket-id.vo";
import type { Ticket } from "./ticket.entity";

/**
 * Nenhum ingresso muda sem o bloqueio do evento dele, obtido com
 * `EventRepository.findByIdForUpdate` antes de ler o ingresso.
 */
export interface TicketRepository {
  findById(id: TicketId): Promise<Ticket | null>;
  /**
   * Um código de outro evento não é encontrado. Chame depois de bloquear o evento,
   * em uma consulta separada, para ler o ingresso como a operação anterior o deixou.
   */
  findByCode(eventId: EventId, code: TicketCode): Promise<Ticket | null>;
  save(ticket: Ticket): Promise<void>;
  /**
   * Vagas ocupadas: ingressos pendentes e confirmados. Para decidir sobre vagas,
   * chame depois de bloquear o evento, em uma consulta separada: só assim a
   * contagem inclui a compra que terminou enquanto esta esperava.
   */
  countOccupied(eventId: EventId): Promise<number>;
  /**
   * Leva os ingressos do evento ao estado final do cancelamento, de uma vez.
   * Chame depois de bloquear o evento, para alcançar também as compras e as
   * respostas do gateway que terminaram enquanto o cancelamento esperava.
   */
  cancelByEvent(eventId: EventId): Promise<void>;
}
