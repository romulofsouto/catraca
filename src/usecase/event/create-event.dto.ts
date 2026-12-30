import type { EventDetailsInput } from "./event-details";

export type CreateEventInput = EventDetailsInput & { actorId: string };

export type CreateEventOutput = { eventId: string };
