import type { Pool } from "pg";
import { getEnv } from "@/src/config/env";
import { ScryptPasswordHasherGateway } from "@/src/infra/gateway/scrypt-password-hasher.gateway";
import { SimulatedPaymentAnswers } from "@/src/infra/gateway/simulated-payment-answers";
import { SimulatedPaymentGateway } from "@/src/infra/gateway/simulated-payment.gateway";
import { createDatabase, createPool, isDatabaseReady } from "@/src/infra/persistence/database";
import { DrizzleUnitOfWork } from "@/src/infra/persistence/drizzle-unit-of-work";
import { EventDrizzleQueries } from "@/src/infra/queries/event/event.drizzle-queries";
import { PartnerDrizzleQueries } from "@/src/infra/queries/partner/partner.drizzle-queries";
import { SessionDrizzleQueries } from "@/src/infra/queries/session/session.drizzle-queries";
import { PurchasedTicketDrizzleQueries } from "@/src/infra/queries/ticket/purchased-ticket.drizzle-queries";
import { AccountDrizzleRepository } from "@/src/infra/repository/account/account.drizzle-repository";
import { EventDrizzleRepository } from "@/src/infra/repository/event/event.drizzle-repository";
import { SessionDrizzleRepository } from "@/src/infra/repository/session/session.drizzle-repository";
import { TicketDrizzleRepository } from "@/src/infra/repository/ticket/ticket.drizzle-repository";
import { AuthenticateAccountUseCase } from "@/src/usecase/account/authenticate-account.usecase";
import { RegisterAccountUseCase } from "@/src/usecase/account/register-account.usecase";
import { CancelEventUseCase } from "@/src/usecase/event/cancel-event.usecase";
import { CreateEventUseCase } from "@/src/usecase/event/create-event.usecase";
import { EditEventUseCase } from "@/src/usecase/event/edit-event.usecase";
import { GetEventOnSaleUseCase } from "@/src/usecase/event/get-event-on-sale.usecase";
import { GetManagedEventUseCase } from "@/src/usecase/event/get-managed-event.usecase";
import { ListEventsOnSaleUseCase } from "@/src/usecase/event/list-events-on-sale.usecase";
import { ListOwnedEventsUseCase } from "@/src/usecase/event/list-owned-events.usecase";
import { PublishEventUseCase } from "@/src/usecase/event/publish-event.usecase";
import { AuthenticatePartnerUseCase } from "@/src/usecase/partner/authenticate-partner.usecase";
import { EndSessionUseCase } from "@/src/usecase/session/end-session.usecase";
import { GetCurrentAccountUseCase } from "@/src/usecase/session/get-current-account.usecase";
import { CheckInTicketUseCase } from "@/src/usecase/ticket/check-in-ticket.usecase";
import { GetTicketUseCase } from "@/src/usecase/ticket/get-ticket.usecase";
import { ListPurchasedTicketsUseCase } from "@/src/usecase/ticket/list-purchased-tickets.usecase";
import { PurchaseTicketUseCase } from "@/src/usecase/ticket/purchase-ticket.usecase";
import { SettleTicketUseCase } from "@/src/usecase/ticket/settle-ticket.usecase";

/**
 * O Next.js pode carregar este módulo mais de uma vez no mesmo processo. O pool
 * fica em `globalThis` para que as cópias dividam as mesmas conexões, e a marca
 * da rotina do gateway, para que só uma rode.
 */
const shared = globalThis as typeof globalThis & {
  catracaPool?: Pool;
  catracaPaymentAnswersStarted?: boolean;
};

function build() {
  const env = getEnv();
  const pool = (shared.catracaPool ??= createPool(env.databaseUrl));
  const db = createDatabase(pool);

  const accounts = new AccountDrizzleRepository(db);
  const sessions = new SessionDrizzleRepository(db);
  const passwordHasher = new ScryptPasswordHasherGateway();
  const unitOfWork = new DrizzleUnitOfWork(db);
  const events = new EventDrizzleRepository(db);
  const tickets = new TicketDrizzleRepository(db);
  const gateway = new SimulatedPaymentGateway(db, {
    fastMs: env.gatewayFastDelayMs,
    slowMs: env.gatewaySlowDelayMs,
  });
  const settleTicket = new SettleTicketUseCase(unitOfWork, events, tickets);
  const eventQueries = new EventDrizzleQueries(db);

  return {
    isDatabaseReady: () => isDatabaseReady(db),
    registerAccount: new RegisterAccountUseCase(accounts, sessions, passwordHasher),
    authenticateAccount: new AuthenticateAccountUseCase(accounts, sessions, passwordHasher),
    getCurrentAccount: new GetCurrentAccountUseCase(new SessionDrizzleQueries(db)),
    endSession: new EndSessionUseCase(sessions),
    authenticatePartner: new AuthenticatePartnerUseCase(new PartnerDrizzleQueries(db)),
    getTicket: new GetTicketUseCase(tickets),
    createEvent: new CreateEventUseCase(events),
    editEvent: new EditEventUseCase(unitOfWork, events, tickets),
    publishEvent: new PublishEventUseCase(unitOfWork, events),
    cancelEvent: new CancelEventUseCase(unitOfWork, events, tickets),
    listOwnedEvents: new ListOwnedEventsUseCase(eventQueries),
    getManagedEvent: new GetManagedEventUseCase(eventQueries),
    listEventsOnSale: new ListEventsOnSaleUseCase(eventQueries),
    getEventOnSale: new GetEventOnSaleUseCase(eventQueries),
    purchaseTicket: new PurchaseTicketUseCase(unitOfWork, events, tickets, gateway),
    checkInTicket: new CheckInTicketUseCase(unitOfWork, events, tickets),
    listPurchasedTickets: new ListPurchasedTicketsUseCase(new PurchasedTicketDrizzleQueries(db)),
    paymentAnswers: new SimulatedPaymentAnswers(db, (answer) => settleTicket.execute(answer)),
  };
}

let dependencies: ReturnType<typeof build> | undefined;

/** Monta as dependências no primeiro uso, para que `next build` não precise de banco. */
export function getDependencies(): ReturnType<typeof build> {
  return (dependencies ??= build());
}

/** Entrega as respostas do gateway enquanto o servidor roda. Chamar de novo não tem efeito. */
export function startPaymentAnswers(): void {
  if (shared.catracaPaymentAnswersStarted) return;
  getDependencies().paymentAnswers.start();
  shared.catracaPaymentAnswersStarted = true;
}
