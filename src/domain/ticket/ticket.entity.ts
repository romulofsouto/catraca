import { EventId } from "@/src/domain/event/event-id.vo";
import type { Event } from "@/src/domain/event/event.entity";
import { TicketAlreadyCheckedInError, TicketNotConfirmedError } from "./errors";
import { TicketBuyer, type SalesChannel } from "./ticket-buyer.vo";
import { TicketCode } from "./ticket-code.vo";
import { TicketId } from "./ticket-id.vo";
import { TicketStatus, type TicketStatusName } from "./ticket-status.vo";

export class Ticket {
  private constructor(
    private readonly _id: TicketId,
    private readonly _eventId: EventId,
    private readonly _code: TicketCode,
    private readonly _buyer: TicketBuyer,
    private _status: TicketStatus,
    private readonly _pricePaidCents: number,
    private readonly _purchasedAt: Date,
    private _checkedInAt: Date | null,
  ) {}

  /** Todo ingresso nasce pendente e guarda o preço do evento naquele momento. */
  static purchase(event: Event, buyer: TicketBuyer): Ticket {
    return new Ticket(
      TicketId.generate(),
      EventId.from(event.id),
      TicketCode.generate(),
      buyer,
      TicketStatus.pending(),
      event.priceCents,
      new Date(),
      null,
    );
  }

  static restore(props: {
    id: string;
    eventId: string;
    code: string;
    accountId: string | null;
    buyerEmail: string | null;
    status: string;
    pricePaidCents: number;
    purchasedAt: Date;
    checkedInAt: Date | null;
  }): Ticket {
    return new Ticket(
      TicketId.from(props.id),
      EventId.from(props.eventId),
      TicketCode.fromTrusted(props.code),
      TicketBuyer.restore(props),
      TicketStatus.create(props.status),
      props.pricePaidCents,
      props.purchasedAt,
      props.checkedInAt,
    );
  }

  /**
   * Aplica a resposta do gateway. Só um ingresso pendente muda; qualquer outra
   * resposta é ignorada. Devolve `true` quando houve mudança.
   */
  settle(approved: boolean): boolean {
    if (!this._status.equals(TicketStatus.pending())) return false;
    this._status = approved ? TicketStatus.confirmed() : TicketStatus.declined();
    return true;
  }

  /**
   * Registra a entrada, uma única vez e sem mudar o estado do ingresso. Chame com
   * o evento bloqueado, depois de `Event.ensureAdmitsPeople`.
   */
  checkIn(): void {
    if (!this._status.equals(TicketStatus.confirmed())) throw new TicketNotConfirmedError();
    if (this._checkedInAt) throw new TicketAlreadyCheckedInError();
    this._checkedInAt = new Date();
  }

  get id(): string {
    return this._id.value;
  }

  get eventId(): string {
    return this._eventId.value;
  }

  get code(): string {
    return this._code.value;
  }

  get channel(): SalesChannel {
    return this._buyer.channel;
  }

  get accountId(): string | null {
    return this._buyer.accountId;
  }

  get buyerEmail(): string | null {
    return this._buyer.email;
  }

  get status(): TicketStatusName {
    return this._status.value;
  }

  get occupiesSeat(): boolean {
    return this._status.occupiesSeat;
  }

  get pricePaidCents(): number {
    return this._pricePaidCents;
  }

  get purchasedAt(): Date {
    return this._purchasedAt;
  }

  /** Hora da entrada, ou `null` enquanto ela não acontece. O cancelamento não a apaga. */
  get checkedInAt(): Date | null {
    return this._checkedInAt;
  }

  toJSON(): never {
    throw new Error("Do not serialize an entity. Use the use case DTO.");
  }
}
