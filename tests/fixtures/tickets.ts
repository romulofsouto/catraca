import { randomUUID } from "node:crypto";
import type { PurchaseTicketInput } from "@/src/usecase/ticket/purchase-ticket.dto";
import { newEmail } from "./accounts";

/** Cartões da tabela do PRD: o final decide o resultado e a demora. */
export const CARDS = {
  approvedFast: "4000000000000001",
  declinedFast: "4000000000000002",
  approvedSlow: "4000000000000003",
  declinedSlow: "4000000000000004",
  /** Final fora da tabela: recusado, rápido. */
  other: "4000000000009999",
};

type Buyer = PurchaseTicketInput["buyer"];

export function showcaseBuyer(accountId: string): Buyer {
  return { channel: "showcase", accountId };
}

export function partnerBuyer(email = newEmail()): Buyer {
  return { channel: "partner", email };
}

/** Dados gravados de um ingresso vendido por parceiro, com um código que nenhum outro teste usa. */
export function newTicketProps(eventId: string) {
  return {
    id: randomUUID() as string,
    eventId,
    code: randomUUID().slice(0, 8).toUpperCase(),
    accountId: null as string | null,
    buyerEmail: newEmail() as string | null,
    status: "pending",
    pricePaidCents: 10_000,
    purchasedAt: new Date("2026-12-30T12:00:00Z"),
    checkedInAt: null as Date | null,
  };
}
