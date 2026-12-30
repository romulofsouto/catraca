import { AccountId } from "@/src/domain/account/account-id.vo";
import type { PurchasedTicketQueries } from "@/src/domain/ticket/purchased-ticket.queries";
import type { ListPurchasedTicketsInput, PurchasedTicket } from "./list-purchased-tickets.dto";

export class ListPurchasedTicketsUseCase {
  constructor(private readonly tickets: PurchasedTicketQueries) {}

  async execute(input: ListPurchasedTicketsInput): Promise<PurchasedTicket[]> {
    return this.tickets.listByAccount(AccountId.from(input.actorId));
  }
}
