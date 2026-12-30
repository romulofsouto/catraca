import type { EventDetailsInput } from "./event-details";

export type EditEventInput = EventDetailsInput & { actorId: string; eventId: string };

/** Valores gravados. */
export type EditEventOutput = EventDetailsInput;
