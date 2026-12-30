import type { EventId } from "./event-id.vo";
import type { Event } from "./event.entity";

export interface EventRepository {
  /**
   * Bloqueia o evento até o fim da transação, para que as alterações de um
   * mesmo evento esperem umas pelas outras. Chame dentro de `UnitOfWork.run`.
   */
  findByIdForUpdate(id: EventId): Promise<Event | null>;
  save(event: Event): Promise<void>;
}
