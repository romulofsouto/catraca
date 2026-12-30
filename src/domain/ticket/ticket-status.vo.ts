import { InvalidTicketStatusError } from "./errors";

const NAMES = ["pending", "confirmed", "declined", "cancelled", "refunded"] as const;

export type TicketStatusName = (typeof NAMES)[number];

/** Estados em que o ingresso ocupa uma vaga do evento. */
export const OCCUPYING_STATUSES: readonly TicketStatusName[] = ["pending", "confirmed"];

/** O que cada ingresso vira quando o evento é cancelado. Os que não aparecem aqui não mudam. */
export const STATUS_AFTER_EVENT_CANCELLATION: Partial<Record<TicketStatusName, TicketStatusName>> =
  { pending: "cancelled", confirmed: "refunded" };

export class TicketStatus {
  private constructor(readonly value: TicketStatusName) {}

  static pending(): TicketStatus {
    return new TicketStatus("pending");
  }

  static confirmed(): TicketStatus {
    return new TicketStatus("confirmed");
  }

  static declined(): TicketStatus {
    return new TicketStatus("declined");
  }

  static create(raw: string): TicketStatus {
    const name = NAMES.find((item) => item === raw);
    if (!name) throw new InvalidTicketStatusError();
    return new TicketStatus(name);
  }

  get occupiesSeat(): boolean {
    return OCCUPYING_STATUSES.includes(this.value);
  }

  equals(other: TicketStatus): boolean {
    return this.value === other.value;
  }
}
