import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventId } from "@/src/domain/event/event-id.vo";
import type { Event } from "@/src/domain/event/event.entity";
import type { EventRepository } from "@/src/domain/event/event.repository";
import { EventNotFoundError } from "@/src/domain/event/errors";

/** Bloqueia e devolve o evento do ator. Chame dentro de `UnitOfWork.run`. */
export async function lockOwnedEvent(
  events: EventRepository,
  { actorId, eventId }: { actorId: string; eventId: string },
): Promise<Event> {
  const id = EventId.tryFrom(eventId);
  const event = id && (await events.findByIdForUpdate(id));
  if (!event?.isOwnedBy(AccountId.from(actorId))) throw new EventNotFoundError();
  return event;
}
