import type { ManagedEvent } from "@/src/domain/event/event.queries";

export type GetManagedEventInput = { actorId: string; eventId: string };

/** Números da regra R12, calculados dos ingressos no momento da leitura. */
export type EventDashboard = {
  confirmed: number;
  pending: number;
  checkedIn: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
};

export type GetManagedEventOutput = Omit<ManagedEvent, "tickets"> & { dashboard: EventDashboard };
