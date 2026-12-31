import { beforeEach, describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import {
  EventAlreadyCancelledError,
  EventCancelledError,
  EventCapacityBelowOccupiedError,
  EventNotAvailableError,
  EventNotFoundError,
  EventNotPublishedError,
  InvalidEventError,
} from "@/src/domain/event/errors";
import { Event } from "@/src/domain/event/event.entity";
import { Ticket } from "@/src/domain/ticket/ticket.entity";
import { InMemoryUnitOfWork } from "@/src/infra/persistence/in-memory-unit-of-work";
import { EventInMemoryQueries } from "@/src/infra/queries/event/event.in-memory-queries";
import { EventInMemoryRepository } from "@/src/infra/repository/event/event.in-memory-repository";
import { TicketInMemoryRepository } from "@/src/infra/repository/ticket/ticket.in-memory-repository";
import { newEventDetails } from "@/tests/fixtures/events";
import { newTicketProps } from "@/tests/fixtures/tickets";
import { CancelEventUseCase } from "./cancel-event.usecase";
import { CreateEventUseCase } from "./create-event.usecase";
import { EditEventUseCase } from "./edit-event.usecase";
import { GetEventOnSaleUseCase } from "./get-event-on-sale.usecase";
import { GetManagedEventUseCase } from "./get-managed-event.usecase";
import { ListEventsOnSaleUseCase } from "./list-events-on-sale.usecase";
import { ListOwnedEventsUseCase } from "./list-owned-events.usecase";
import { PublishEventUseCase } from "./publish-event.usecase";

const A = AccountId.generate().value;
const B = AccountId.generate().value;
const INVALID = {
  name: " ",
  startsAt: new Date(Number.NaN),
  location: "",
  capacity: 0,
  priceCents: Number.NaN,
};

const ZEROS = {
  confirmed: 0,
  pending: 0,
  checkedIn: 0,
  availableSeats: 0,
  revenueCents: 0,
  refunded: 0,
};

let events: EventInMemoryRepository;
let tickets: TicketInMemoryRepository;
let create: CreateEventUseCase;
let edit: EditEventUseCase;
let cancel: CancelEventUseCase;
let publish: PublishEventUseCase;
let listOwned: ListOwnedEventsUseCase;
let getManaged: GetManagedEventUseCase;
let listOnSale: ListEventsOnSaleUseCase;
let getOnSale: GetEventOnSaleUseCase;

beforeEach(() => {
  events = new EventInMemoryRepository();
  tickets = new TicketInMemoryRepository();
  const unitOfWork = new InMemoryUnitOfWork();
  const queries = new EventInMemoryQueries(events, tickets);
  create = new CreateEventUseCase(events);
  edit = new EditEventUseCase(unitOfWork, events, tickets);
  publish = new PublishEventUseCase(unitOfWork, events);
  cancel = new CancelEventUseCase(unitOfWork, events, tickets);
  listOwned = new ListOwnedEventsUseCase(queries);
  getManaged = new GetManagedEventUseCase(queries);
  listOnSale = new ListEventsOnSaleUseCase(queries);
  getOnSale = new GetEventOnSaleUseCase(queries);
});

async function invalidCodes(attempt: Promise<unknown>): Promise<string[]> {
  const error = await attempt.catch((thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(InvalidEventError);
  return (error as InvalidEventError).errors.map(({ code }) => code);
}

const ALL_INVALID = [
  "INVALID_EVENT_NAME",
  "EVENT_START_NOT_IN_FUTURE",
  "INVALID_EVENT_LOCATION",
  "INVALID_EVENT_CAPACITY",
  "INVALID_EVENT_PRICE",
];

describe("criar", () => {
  it("grava um rascunho do ator", async () => {
    const details = newEventDetails();
    const { eventId } = await create.execute({ actorId: A, ...details });

    expect(events.items.get(eventId)).toMatchObject({ ...details, ownerId: A, status: "draft" });
  });

  it("criar reune todos os campos invalidos", async () => {
    expect(await invalidCodes(create.execute({ actorId: A, ...INVALID }))).toEqual(ALL_INVALID);
    expect(events.items.size).toBe(0);
  });
});

describe("editar", () => {
  it("grava os novos dados e devolve os valores gravados", async () => {
    const { eventId } = await create.execute({ actorId: A, ...newEventDetails() });
    const changes = { ...newEventDetails(), capacity: 5, priceCents: 15_000 };

    const output = await edit.execute({
      actorId: A,
      eventId,
      ...changes,
      name: `  ${changes.name} `,
    });
    expect(output).toEqual(changes);
    expect(events.items.get(eventId)).toMatchObject({ ...changes, status: "draft" });
  });

  it("recusa reune todos os campos invalidos e nao altera o evento", async () => {
    const details = newEventDetails();
    const { eventId } = await create.execute({ actorId: A, ...details });

    expect(await invalidCodes(edit.execute({ actorId: A, eventId, ...INVALID }))).toEqual(
      ALL_INVALID,
    );
    expect(events.items.get(eventId)).toMatchObject(details);
  });

  describe("com 3 vagas ocupadas", () => {
    let eventId: string;
    const details = { ...newEventDetails(), capacity: 5 };

    beforeEach(async () => {
      ({ eventId } = await create.execute({ actorId: A, ...details }));
      for (const status of ["confirmed", "confirmed", "pending", "declined", "refunded"]) {
        await tickets.save(Ticket.restore({ ...newTicketProps(eventId), status }));
      }
    });

    it("lotacao abaixo das vagas ocupadas e recusada com o numero", async () => {
      const error = await edit
        .execute({ actorId: A, eventId, ...details, capacity: 2 })
        .catch((thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(InvalidEventError);
      const [refused, ...others] = (error as InvalidEventError).errors;
      expect(others).toEqual([]);
      expect(refused).toBeInstanceOf(EventCapacityBelowOccupiedError);
      expect(refused).toMatchObject({ occupiedSeats: 3 });
      expect(events.items.get(eventId)?.capacity).toBe(5);

      for (const capacity of [3, 4]) {
        await edit.execute({ actorId: A, eventId, ...details, capacity });
        expect(events.items.get(eventId)?.capacity).toBe(capacity);
      }
    });

    it("a recusa da lotacao vem junto com a dos outros campos", async () => {
      const attempt = edit.execute({ actorId: A, eventId, ...details, capacity: 2, priceCents: 0 });
      expect(await invalidCodes(attempt)).toEqual([
        "EVENT_CAPACITY_BELOW_OCCUPIED",
        "INVALID_EVENT_PRICE",
      ]);
      expect(events.items.get(eventId)).toMatchObject(details);
    });
  });
});

describe("publicar", () => {
  it("coloca o evento a venda, e publicar de novo nao muda nada", async () => {
    const { eventId } = await create.execute({ actorId: A, ...newEventDetails() });
    await publish.execute({ actorId: A, eventId });
    await publish.execute({ actorId: A, eventId });
    expect(events.items.get(eventId)?.status).toBe("published");
  });
});

describe("cancelar", () => {
  const STATUSES = ["pending", "confirmed", "declined", "cancelled", "refunded"];

  async function newPublished() {
    const { eventId } = await create.execute({ actorId: A, ...newEventDetails() });
    await publish.execute({ actorId: A, eventId });
    // Um ingresso de cada estado, em cada canal.
    for (const buyer of [{}, { accountId: B, buyerEmail: null }]) {
      for (const status of STATUSES) {
        await tickets.save(Ticket.restore({ ...newTicketProps(eventId), ...buyer, status }));
      }
    }
    return eventId;
  }

  const snapshot = (eventId: string) =>
    [...tickets.items.values()]
      .filter((ticket) => ticket.eventId === eventId)
      .map(({ id, code, channel, accountId, buyerEmail, status, pricePaidCents }) => ({
        ticket: [id, code, channel, accountId, buyerEmail, pricePaidCents],
        status,
      }));

  it("cancelar muda os ingressos do evento e de nenhum outro", async () => {
    const [target, other] = [await newPublished(), await newPublished()];
    const [before, otherBefore] = [snapshot(target), snapshot(other)];

    await cancel.execute({ actorId: A, eventId: target });

    expect(events.items.get(target)?.status).toBe("cancelled");
    const after = snapshot(target);
    expect(after.map(({ ticket }) => ticket)).toEqual(before.map(({ ticket }) => ticket));
    const final = ["cancelled", "refunded", "declined", "cancelled", "refunded"];
    expect(after.map(({ status }) => status)).toEqual([...final, ...final]);
    expect(events.items.get(other)?.status).toBe("published");
    expect(snapshot(other)).toEqual(otherBefore);
  });

  it("rascunho e evento ja cancelado sao recusados", async () => {
    const { eventId: draft } = await create.execute({ actorId: A, ...newEventDetails() });
    await expect(cancel.execute({ actorId: A, eventId: draft })).rejects.toThrow(
      EventNotPublishedError,
    );
    expect(events.items.get(draft)?.status).toBe("draft");

    const eventId = await newPublished();
    await cancel.execute({ actorId: A, eventId });
    const before = snapshot(eventId);
    await expect(cancel.execute({ actorId: A, eventId })).rejects.toThrow(
      EventAlreadyCancelledError,
    );
    expect(snapshot(eventId)).toEqual(before);
  });

  it("editar evento cancelado nao confere os campos", async () => {
    const eventId = await newPublished();
    await cancel.execute({ actorId: A, eventId });
    const { name } = events.items.get(eventId)!;
    for (const details of [INVALID, newEventDetails()]) {
      await expect(edit.execute({ actorId: A, eventId, ...details })).rejects.toThrow(
        EventCancelledError,
      );
    }
    await expect(publish.execute({ actorId: A, eventId })).rejects.toThrow(EventCancelledError);
    expect(events.items.get(eventId)).toMatchObject({ name, status: "cancelled" });
  });

  it("so o dono cancela", async () => {
    const eventId = await newPublished();
    const before = snapshot(eventId);
    for (const target of [
      { actorId: B, eventId },
      { actorId: A, eventId: "00000000-0000-4000-8000-000000000000" },
      { actorId: A, eventId: "abc" },
    ]) {
      await expect(cancel.execute(target)).rejects.toThrow(EventNotFoundError);
    }
    expect(events.items.get(eventId)?.status).toBe("published");
    expect(snapshot(eventId)).toEqual(before);
  });
});

describe("eventos de outro organizador", () => {
  it("editar evento de outro organizador responde como inexistente", async () => {
    const details = newEventDetails();
    const { eventId } = await create.execute({ actorId: A, ...details });
    const never = "00000000-0000-4000-8000-000000000000";

    for (const target of [
      { actorId: B, eventId },
      { actorId: A, eventId: never },
      { actorId: A, eventId: "abc" },
    ]) {
      for (const attempt of [
        edit.execute({ ...target, ...newEventDetails() }),
        edit.execute({ ...target, ...INVALID }),
        publish.execute(target),
        getManaged.execute(target),
      ]) {
        await expect(attempt).rejects.toThrow(EventNotFoundError);
      }
    }
    expect(events.items.get(eventId)).toMatchObject({ ...details, status: "draft" });
  });

  it("cada organizador lista e abre somente os seus", async () => {
    const details = newEventDetails();
    const { eventId } = await create.execute({ actorId: A, ...details });

    await expect(listOwned.execute({ actorId: B })).resolves.toEqual([]);
    await expect(listOwned.execute({ actorId: A })).resolves.toEqual([
      { id: eventId, name: details.name, startsAt: details.startsAt, status: "draft" },
    ]);
    await expect(getManaged.execute({ actorId: A, eventId })).resolves.toEqual({
      id: eventId,
      ...details,
      status: "draft",
      dashboard: { ...ZEROS, availableSeats: details.capacity },
    });
  });
});

describe("painel", () => {
  async function newPublished(changes = {}) {
    const details = { ...newEventDetails(), ...changes };
    const { eventId } = await create.execute({ actorId: A, ...details });
    await publish.execute({ actorId: A, eventId });
    return { eventId, details };
  }

  type Changes = Partial<ReturnType<typeof newTicketProps>>;
  const addTicket = (eventId: string, changes: Changes) =>
    tickets.save(Ticket.restore({ ...newTicketProps(eventId), ...changes }));

  const dashboardOf = async (eventId: string) =>
    (await getManaged.execute({ actorId: A, eventId })).dashboard;

  const checkedInAt = new Date("2030-06-16T00:30:00Z");

  it("cada estado de ingresso conta so onde deve", async () => {
    const { eventId } = await newPublished();
    for (const buyer of [{}, { accountId: B, buyerEmail: null }]) {
      for (const status of ["pending", "confirmed", "declined", "cancelled", "refunded"]) {
        await addTicket(eventId, { ...buyer, status });
      }
      for (const status of ["confirmed", "refunded"]) {
        await addTicket(eventId, { ...buyer, status, checkedInAt });
      }
    }
    expect(await dashboardOf(eventId)).toEqual({
      confirmed: 4,
      pending: 2,
      checkedIn: 2,
      availableSeats: 94,
      revenueCents: 40_000,
      refunded: 4,
    });
  });

  it("receita usa o preco de cada compra", async () => {
    const { eventId, details } = await newPublished();
    for (let count = 0; count < 2; count++) await addTicket(eventId, { status: "confirmed" });
    await edit.execute({ actorId: A, eventId, ...details, priceCents: 15_000 });
    expect((await dashboardOf(eventId)).revenueCents).toBe(20_000);
    await addTicket(eventId, { status: "confirmed", pricePaidCents: 15_000 });
    expect(await dashboardOf(eventId)).toMatchObject({ confirmed: 3, revenueCents: 35_000 });
  });

  it("evento cancelado zera tudo menos estornados", async () => {
    const { eventId } = await newPublished();
    await addTicket(eventId, { status: "confirmed", checkedInAt });
    await addTicket(eventId, { status: "pending" });
    await cancel.execute({ actorId: A, eventId });
    expect(await dashboardOf(eventId)).toEqual({ ...ZEROS, refunded: 1 });
  });

  it("ingressos de outro evento nao entram", async () => {
    const [target, other] = [await newPublished(), await newPublished()];
    await addTicket(target.eventId, { status: "pending" });
    await addTicket(other.eventId, { status: "confirmed", checkedInAt });
    expect(await dashboardOf(target.eventId)).toEqual({
      ...ZEROS,
      pending: 1,
      availableSeats: 99,
    });
  });
});

describe("vitrine", () => {
  it("fica vazia sem eventos publicados", async () => {
    await create.execute({ actorId: A, ...newEventDetails() });
    await expect(listOnSale.execute()).resolves.toEqual([]);
  });

  it("mostra somente publicados, por inicio", async () => {
    const later = { ...newEventDetails(), startsAt: new Date("2031-01-01T00:00:00Z") };
    const sooner = newEventDetails();
    for (const details of [later, sooner]) {
      const { eventId } = await create.execute({ actorId: A, ...details });
      await publish.execute({ actorId: A, eventId });
    }
    const listed = await listOnSale.execute();
    expect(listed.map(({ name }) => name)).toEqual([sooner.name, later.name]);
  });

  it("abre um publicado, sem expor dono, e recusa os demais", async () => {
    const { name, startsAt, location, priceCents, ...rest } = newEventDetails();
    const { eventId } = await create.execute({
      actorId: A,
      name,
      startsAt,
      location,
      priceCents,
      ...rest,
    });
    for (const id of [eventId, "00000000-0000-4000-8000-000000000000", "abc"]) {
      await expect(getOnSale.execute({ eventId: id })).rejects.toThrow(EventNotAvailableError);
    }

    await publish.execute({ actorId: A, eventId });
    await expect(getOnSale.execute({ eventId })).resolves.toEqual({
      id: eventId,
      name,
      startsAt,
      location,
      priceCents,
      availableSeats: rest.capacity,
    });
  });

  it("nao mostra um evento cancelado", async () => {
    const cancelled = Event.restore({
      ...newEventDetails(),
      id: "00000000-0000-4000-8000-000000000001",
      ownerId: A,
      status: "cancelled",
      createdAt: new Date(),
    });
    await events.save(cancelled);
    await expect(listOnSale.execute()).resolves.toEqual([]);
    await expect(getOnSale.execute({ eventId: cancelled.id })).rejects.toThrow(
      EventNotAvailableError,
    );
  });
});
