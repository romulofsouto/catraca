import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { EventId } from "./event-id.vo";
import type { EventStatusName } from "./event-status.vo";

export type EventOnSale = {
  id: string;
  name: string;
  startsAt: Date;
  location: string;
  priceCents: number;
  /** Lotação menos os ingressos pendentes e confirmados. Não mostre o número na vitrine. */
  availableSeats: number;
};

export type OwnedEvent = {
  id: string;
  name: string;
  startsAt: Date;
  status: EventStatusName;
};

/** Totais dos ingressos de um evento, somados os dois canais de venda. */
export type TicketTotals = {
  confirmed: number;
  pending: number;
  /** Confirmados que já entraram. */
  checkedIn: number;
  refunded: number;
  /** Soma do preço pago em cada ingresso confirmado. */
  revenueCents: number;
};

export type ManagedEvent = {
  id: string;
  name: string;
  startsAt: Date;
  location: string;
  capacity: number;
  priceCents: number;
  status: EventStatusName;
  tickets: TicketTotals;
};

/** As listas vêm por data de início e, em caso de empate, por ID. */
export interface EventQueries {
  listOnSale(): Promise<EventOnSale[]>;
  findOnSale(id: EventId): Promise<EventOnSale | null>;
  listByOwner(ownerId: AccountId): Promise<OwnedEvent[]>;
  /** O evento e os totais vêm da mesma leitura: nunca são de momentos diferentes. */
  findByOwner(id: EventId, ownerId: AccountId): Promise<ManagedEvent | null>;
}
