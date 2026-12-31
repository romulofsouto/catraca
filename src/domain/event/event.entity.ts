import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventCapacity } from "./event-capacity.vo";
import { EventId } from "./event-id.vo";
import { EventLocation } from "./event-location.vo";
import { EventName } from "./event-name.vo";
import { EventPrice } from "./event-price.vo";
import { EventStart } from "./event-start.vo";
import { EventStatus, type EventStatusName } from "./event-status.vo";
import {
  EventAlreadyCancelledError,
  EventCancelledError,
  EventNotPublishedError,
} from "./errors";

/** Dados que o organizador preenche, na criação e na edição. */
export type EventDetails = {
  name: EventName;
  start: EventStart;
  location: EventLocation;
  capacity: EventCapacity;
  price: EventPrice;
};

export class Event {
  private constructor(
    private readonly _id: EventId,
    private readonly _ownerId: AccountId,
    private _details: EventDetails,
    private _status: EventStatus,
    private readonly _createdAt: Date,
  ) {}

  /** Todo evento nasce rascunho. */
  static create(ownerId: AccountId, details: EventDetails): Event {
    return new Event(EventId.generate(), ownerId, details, EventStatus.draft(), new Date());
  }

  static restore(props: {
    id: string;
    ownerId: string;
    name: string;
    startsAt: Date;
    location: string;
    capacity: number;
    priceCents: number;
    status: string;
    createdAt: Date;
  }): Event {
    return new Event(
      EventId.from(props.id),
      AccountId.from(props.ownerId),
      {
        name: EventName.fromTrusted(props.name),
        start: EventStart.fromTrusted(props.startsAt),
        location: EventLocation.fromTrusted(props.location),
        capacity: EventCapacity.fromTrusted(props.capacity),
        price: EventPrice.fromTrusted(props.priceCents),
      },
      EventStatus.create(props.status),
      props.createdAt,
    );
  }

  /** Um evento cancelado não muda mais. */
  ensureCanChange(): void {
    if (this.isCancelled) throw new EventCancelledError();
  }

  /** Ninguém entra em um evento cancelado. A data do evento não limita o check-in. */
  ensureAdmitsPeople(): void {
    if (this.isCancelled) throw new EventCancelledError();
  }

  /**
   * Vale para rascunhos e publicados, e não muda o estado. A lotação não pode
   * ficar abaixo das vagas ocupadas, contadas com o evento bloqueado.
   */
  edit(details: EventDetails, occupiedSeats: number): void {
    this.ensureCanChange();
    details.capacity.ensureFits(occupiedSeats);
    this._details = details;
  }

  /** Publicar de novo um evento publicado não altera nada. */
  publish(): void {
    this.ensureCanChange();
    this._status = EventStatus.published();
  }

  /**
   * Só um publicado é cancelado, mesmo depois do início, e não há volta. Os
   * ingressos mudam na mesma transação, com `TicketRepository.cancelByEvent`.
   */
  cancel(): void {
    if (this.isCancelled) throw new EventAlreadyCancelledError();
    if (!this.isOnSale) throw new EventNotPublishedError();
    this._status = EventStatus.cancelled();
  }

  /** Vagas ainda à venda. Um evento cancelado não tem nenhuma. */
  availableSeats(occupiedSeats: number): number {
    if (this.isCancelled) return 0;
    return this.capacity - occupiedSeats;
  }

  /** Só publicados são vendidos, mesmo depois do início. */
  get isOnSale(): boolean {
    return this._status.equals(EventStatus.published());
  }

  private get isCancelled(): boolean {
    return this._status.equals(EventStatus.cancelled());
  }

  isOwnedBy(accountId: AccountId): boolean {
    return this._ownerId.equals(accountId);
  }

  get id(): string {
    return this._id.value;
  }

  get ownerId(): string {
    return this._ownerId.value;
  }

  get name(): string {
    return this._details.name.value;
  }

  get startsAt(): Date {
    return this._details.start.value;
  }

  get location(): string {
    return this._details.location.value;
  }

  get capacity(): number {
    return this._details.capacity.value;
  }

  get priceCents(): number {
    return this._details.price.value;
  }

  get status(): EventStatusName {
    return this._status.value;
  }

  get createdAt(): Date {
    return this._createdAt;
  }

  toJSON(): never {
    throw new Error("Do not serialize an entity. Use the use case DTO.");
  }
}
