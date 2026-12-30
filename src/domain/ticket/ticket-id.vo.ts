import { InvalidIdError } from "@/src/domain/_shared/errors";
import { Id } from "@/src/domain/_shared/id.vo";

export class TicketId extends Id {
  // Diferencia este tipo dos outros identificadores no compilador.
  declare private readonly kind: "TicketId";

  static generate(): TicketId {
    return new TicketId(Id.newValue());
  }

  static from(raw: string): TicketId {
    return new TicketId(Id.parse(raw));
  }

  /** Para valores vindos de fora: um identificador mal formado vale como inexistente. */
  static tryFrom(raw: string): TicketId | null {
    try {
      return TicketId.from(raw);
    } catch (error) {
      if (error instanceof InvalidIdError) return null;
      throw error;
    }
  }
}
