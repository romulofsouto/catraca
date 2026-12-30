import type { AccountId } from "@/src/domain/account/account-id.vo";
import type { TicketStatusName } from "./ticket-status.vo";

/** Ingresso como o comprador o vê, com o nome e a data atuais do evento. */
export type PurchasedTicket = {
  eventName: string;
  startsAt: Date;
  code: string;
  status: TicketStatusName;
};

export interface PurchasedTicketQueries {
  /** Da compra mais recente à mais antiga e, em caso de empate, por ID decrescente. */
  listByAccount(accountId: AccountId): Promise<PurchasedTicket[]>;
}
