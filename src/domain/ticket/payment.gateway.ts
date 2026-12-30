import type { CardNumber } from "./card-number.vo";
import type { Ticket } from "./ticket.entity";

export interface PaymentGateway {
  /** Só registra o pedido. O resultado chega depois, por `SettleTicketUseCase`. */
  requestCharge(ticket: Ticket, card: CardNumber): Promise<void>;
}
