import type { EventStatusName } from "./event-status.vo";

/** Vagas ainda à venda: lotação menos as ocupadas. Um evento cancelado não tem nenhuma. */
export function availableSeats(
  event: { status: EventStatusName; capacity: number },
  occupiedSeats: number,
): number {
  if (event.status === "cancelled") return 0;
  return event.capacity - occupiedSeats;
}
