import { Ticket } from "@/src/domain/ticket/ticket.entity";
import type { tickets } from "@/src/infra/persistence/schema/tickets";

export class TicketMapper {
  static toDomain(row: typeof tickets.$inferSelect): Ticket {
    return Ticket.restore(row);
  }

  static toRow(ticket: Ticket): typeof tickets.$inferInsert {
    return {
      id: ticket.id,
      eventId: ticket.eventId,
      code: ticket.code,
      channel: ticket.channel,
      accountId: ticket.accountId,
      buyerEmail: ticket.buyerEmail,
      status: ticket.status,
      pricePaidCents: ticket.pricePaidCents,
      purchasedAt: ticket.purchasedAt,
      checkedInAt: ticket.checkedInAt,
    };
  }
}
