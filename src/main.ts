import type { Pool } from "pg";
import { getEnv } from "@/src/config/env";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { createDatabase, createPool, isDatabaseReady } from "@/src/infra/persistence/database";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { EventDrizzleQueries } from "@/src/infra/queries/event/event.drizzle-queries";
import { SessionDrizzleQueries } from "@/src/infra/queries/session/session.drizzle-queries";
import { AccountDrizzleRepository } from "@/src/infra/repository/account/account.drizzle-repository";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { SessionDrizzleRepository } from "@/src/infra/repository/session/session.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { AuthenticateAccountUseCase } from "@/src/usecase/account/authenticate-account.usecase";
import { RegisterAccountUseCase } from "@/src/usecase/account/register-account.usecase";
import { CreateEventUseCase } from "@/src/usecase/event/create-event.usecase";
import { EditEventUseCase } from "@/src/usecase/event/edit-event.usecase";
import { GetEventOnSaleUseCase } from "@/src/usecase/event/get-event-on-sale.usecase";
import { GetManagedEventUseCase } from "@/src/usecase/event/get-managed-event.usecase";
import { ListEventsOnSaleUseCase } from "@/src/usecase/event/list-events-on-sale.usecase";
import { ListOwnedEventsUseCase } from "@/src/usecase/event/list-owned-events.usecase";
import { PublishEventUseCase } from "@/src/usecase/event/publish-event.usecase";
import { EndSessionUseCase } from "@/src/usecase/session/end-session.usecase";
import { GetCurrentAccountUseCase } from "@/src/usecase/session/get-current-account.usecase";

/**
 * O Next.js pode carregar este módulo mais de uma vez no mesmo processo. O pool
 * fica em `globalThis` para que as cópias dividam as mesmas conexões.
 */
const shared = globalThis as typeof globalThis & { catracaPool?: Pool };

function build() {
  const pool = (shared.catracaPool ??= createPool(getEnv().databaseUrl));
  const db = createDatabase(pool);

  const accounts = new AccountDrizzleRepository(db);
  const sessions = new SessionDrizzleRepository(db);
  const passwordHasher = new ScryptPasswordHasherGateway();
  const unitOfWork = new DrizzleUnitOfWork(db);
  const events = new EventDrizzleRepository(db);
  const tickets = new TicketDrizzleRepository(db);
  const eventQueries = new EventDrizzleQueries(db);

  return {
    isDatabaseReady: () => isDatabaseReady(db),
    registerAccount: new RegisterAccountUseCase(accounts, sessions, passwordHasher),
    authenticateAccount: new AuthenticateAccountUseCase(accounts, sessions, passwordHasher),
    getCurrentAccount: new GetCurrentAccountUseCase(new SessionDrizzleQueries(db)),
    endSession: new EndSessionUseCase(sessions),
    createEvent: new CreateEventUseCase(events),
    editEvent: new EditEventUseCase(unitOfWork, events, tickets),
    publishEvent: new PublishEventUseCase(unitOfWork, events),
    listOwnedEvents: new ListOwnedEventsUseCase(eventQueries),
    getManagedEvent: new GetManagedEventUseCase(eventQueries),
    listEventsOnSale: new ListEventsOnSaleUseCase(eventQueries),
    getEventOnSale: new GetEventOnSaleUseCase(eventQueries),
  };
}

let dependencies: ReturnType<typeof build> | undefined;

/** Monta as dependências no primeiro uso, para que `next build` não precise de banco. */
export function getDependencies(): ReturnType<typeof build> {
  return (dependencies ??= build());
}
