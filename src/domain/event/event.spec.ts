import { describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { EventCapacity } from "./event-capacity.vo";
import { EventId } from "./event-id.vo";
import { EventLocation } from "./event-location.vo";
import { EventName } from "./event-name.vo";
import { EventPrice } from "./event-price.vo";
import { EventStart } from "./event-start.vo";
import { EventStatus } from "./event-status.vo";
import { Event } from "./event.entity";
import {
  EventAlreadyCancelledError,
  EventCancelledError,
  EventCapacityBelowOccupiedError,
  EventCapacityTooLargeError,
  EventLocationTooLongError,
  EventNameTooLongError,
  EventNotPublishedError,
  EventPriceTooLargeError,
  EventStartNotInFutureError,
  InvalidEventCapacityError,
  InvalidEventLocationError,
  InvalidEventNameError,
  InvalidEventPriceError,
  InvalidEventStatusError,
} from "./errors";

const NOW = new Date("2027-01-10T12:00:00Z");

function details(name = "Noite de Choro") {
  return {
    name: EventName.create(name),
    start: EventStart.create(new Date("2027-01-10T12:00:01Z"), NOW),
    location: EventLocation.create("Bar do Zeca"),
    capacity: EventCapacity.create(100),
    price: EventPrice.create(10_000),
  };
}

describe("campos do evento", () => {
  it("nome aceita 1 e 120 e recusa vazio e 121", () => {
    expect(EventName.create(" A ").value).toBe("A");
    expect(EventName.create("🎫".repeat(120)).value).toBe("🎫".repeat(120));
    expect(() => EventName.create("   ")).toThrow(InvalidEventNameError);
    expect(() => EventName.create("a\u0000b")).toThrow(InvalidEventNameError);
    expect(() => EventName.create("a".repeat(121))).toThrow(EventNameTooLongError);
  });

  it("local aceita 1 e 160 e recusa vazio e 161", () => {
    expect(EventLocation.create(" A ").value).toBe("A");
    expect(EventLocation.create("🎫".repeat(160)).value).toBe("🎫".repeat(160));
    expect(() => EventLocation.create("   ")).toThrow(InvalidEventLocationError);
    expect(() => EventLocation.create("a\nb")).toThrow(InvalidEventLocationError);
    expect(() => EventLocation.create("a".repeat(161))).toThrow(EventLocationTooLongError);
  });

  it("inicio recusa o instante atual e aceita o seguinte", () => {
    const next = new Date(NOW.getTime() + 1);
    expect(EventStart.create(next, NOW).value).toEqual(next);
    for (const refused of [NOW, new Date(NOW.getTime() - 1), new Date(Number.NaN)]) {
      expect(() => EventStart.create(refused, NOW)).toThrow(EventStartNotInFutureError);
    }
  });

  it("lotacao aceita 1 e 100000 e recusa 0, 1,5 e 100001", () => {
    expect(EventCapacity.create(1).value).toBe(1);
    expect(EventCapacity.create(100_000).value).toBe(100_000);
    for (const refused of [0, -1, 1.5, Number.NaN]) {
      expect(() => EventCapacity.create(refused)).toThrow(InvalidEventCapacityError);
    }
    expect(() => EventCapacity.create(100_001)).toThrow(EventCapacityTooLargeError);
  });

  it("preco aceita 1 e 10000000 centavos e recusa 0 e acima", () => {
    expect(EventPrice.create(1).value).toBe(1);
    expect(EventPrice.create(10_000_000).value).toBe(10_000_000);
    for (const refused of [0, -1, 1.5, Number.NaN]) {
      expect(() => EventPrice.create(refused)).toThrow(InvalidEventPriceError);
    }
    expect(() => EventPrice.create(10_000_001)).toThrow(EventPriceTooLargeError);
  });

  it("estado aceita somente os tres valores", () => {
    expect(EventStatus.create("cancelled").value).toBe("cancelled");
    expect(() => EventStatus.create("deleted")).toThrow(InvalidEventStatusError);
  });

  it("identificador mal formado vale como inexistente", () => {
    const id = EventId.generate();
    expect(EventId.tryFrom(id.value.toUpperCase())?.equals(id)).toBe(true);
    expect(EventId.tryFrom("abc")).toBeNull();
  });
});

describe("Event", () => {
  const owner = AccountId.generate();

  function restore(status: string) {
    return Event.restore({
      id: EventId.generate().value,
      ownerId: owner.value,
      name: "Noite de Choro",
      startsAt: new Date("2020-01-01T00:00:00Z"),
      location: "Bar do Zeca",
      capacity: 100,
      priceCents: 10_000,
      status,
      createdAt: new Date("2019-01-01T00:00:00Z"),
    });
  }

  it("evento nasce rascunho e publicar nao confere a data", () => {
    expect(Event.create(owner, details()).status).toBe("draft");

    const past = restore("draft");
    past.publish();
    expect(past.status).toBe("published");
    past.publish();
    expect(past.status).toBe("published");
  });

  it("so evento publicado e cancelado", () => {
    // O início já passou, e mesmo assim o cancelamento vale.
    const published = restore("published");
    published.cancel();
    expect(published.status).toBe("cancelled");
    expect(() => published.cancel()).toThrow(EventAlreadyCancelledError);
    expect(published.status).toBe("cancelled");

    const draft = restore("draft");
    expect(() => draft.cancel()).toThrow(EventNotPublishedError);
    expect(draft.status).toBe("draft");
  });

  it("evento cancelado nao e editado nem publicado", () => {
    const event = restore("cancelled");
    expect(() => event.ensureCanChange()).toThrow(EventCancelledError);
    expect(() => event.edit(details("Outro nome"), 0)).toThrow(EventCancelledError);
    expect(() => event.publish()).toThrow(EventCancelledError);
    expect(event).toMatchObject({ name: "Noite de Choro", status: "cancelled" });
    for (const status of ["draft", "published"]) {
      expect(() => restore(status).ensureCanChange()).not.toThrow();
    }
  });

  it("editar troca os dados e mantem estado, dono e identificador", () => {
    const event = restore("published");
    const { id } = event;
    event.edit(details("Outro nome"), 0);
    expect(event).toMatchObject({ id, name: "Outro nome", status: "published" });
    expect(event.isOwnedBy(owner)).toBe(true);
    expect(event.isOwnedBy(AccountId.generate())).toBe(false);
  });

  it("lotacao abaixo das vagas ocupadas nao muda o evento", () => {
    const event = restore("published");
    expect(() => event.edit(details("Outro nome"), 101)).toThrow(EventCapacityBelowOccupiedError);
    expect(event.name).toBe("Noite de Choro");
    event.edit(details("Outro nome"), 100);
    expect(event.name).toBe("Outro nome");
  });

  it("vagas disponiveis sao zero em evento cancelado", () => {
    expect(restore("draft").availableSeats(0)).toBe(100);
    expect(restore("published").availableSeats(0)).toBe(100);
    expect(restore("published").availableSeats(99)).toBe(1);
    expect(restore("published").availableSeats(100)).toBe(0);
    expect(restore("cancelled").availableSeats(10)).toBe(0);
  });

  it("so um publicado esta a venda", () => {
    expect(restore("published").isOnSale).toBe(true);
    expect(restore("draft").isOnSale).toBe(false);
    expect(restore("cancelled").isOnSale).toBe(false);
  });
});
