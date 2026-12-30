import { InvalidIdError } from "@/src/domain/_shared/errors";
import { Id } from "@/src/domain/_shared/id.vo";

export class EventId extends Id {
  // Diferencia este tipo dos outros identificadores no compilador.
  declare private readonly kind: "EventId";

  static generate(): EventId {
    return new EventId(Id.newValue());
  }

  static from(raw: string): EventId {
    return new EventId(Id.parse(raw));
  }

  /** Para valores vindos de fora: um identificador mal formado vale como inexistente. */
  static tryFrom(raw: string): EventId | null {
    try {
      return EventId.from(raw);
    } catch (error) {
      if (error instanceof InvalidIdError) return null;
      throw error;
    }
  }
}
