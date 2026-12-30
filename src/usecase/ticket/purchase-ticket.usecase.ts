import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { Email } from "@/src/domain/account/email.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { EventRepository } from "@/src/domain/event/event.repository";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import { CardNumber } from "@/src/domain/ticket/card-number.vo";
import { SoldOutError } from "@/src/domain/ticket/errors";
import type { PaymentGateway } from "@/src/domain/ticket/payment.gateway";
import { TicketBuyer } from "@/src/domain/ticket/ticket-buyer.vo";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import type { TicketRepository } from "@/src/domain/ticket/ticket.repository";
import { toOutput, type PurchaseTicketInput, type PurchaseTicketOutput } from "./purchase-ticket.dto";

function toBuyer(buyer: PurchaseTicketInput["buyer"]): TicketBuyer {
  return buyer.channel === "showcase"
    ? TicketBuyer.showcase(AccountId.from(buyer.accountId))
    : TicketBuyer.partner(Email.create(buyer.email));
}

/** Compra de qualquer canal. Confere cartão, evento e vaga, nesta ordem. */
export class PurchaseTicketUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly events: EventRepository,
    private readonly tickets: TicketRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  async execute(input: PurchaseTicketInput): Promise<PurchaseTicketOutput> {
    const card = CardNumber.create(input.cardNumber);
    const buyer = toBuyer(input.buyer);
    const eventId = EventId.tryFrom(input.eventId);
    if (!eventId) throw new EventNotAvailableError();

    return this.unitOfWork.run(async () => {
      const event = await this.events.findByIdForUpdate(eventId);
      if (!event?.isOnSale) throw new EventNotAvailableError();

      // Depois do bloqueio e em outra consulta, para contar as compras que acabaram de terminar.
      const occupied = await this.tickets.countOccupied(eventId);
      if (event.availableSeats(occupied) < 1) throw new SoldOutError();

      const ticket = Ticket.purchase(event, buyer);
      await this.tickets.save(ticket);
      await this.gateway.requestCharge(ticket, card);
      return toOutput(ticket);
    });
  }
}
