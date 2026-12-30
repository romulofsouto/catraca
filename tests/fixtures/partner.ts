import { newEmail } from "./accounts";
import { CARDS } from "./tickets";

/** Chave que a seed grava quando `PARTNER_API_KEY` não é definida. */
export const PARTNER_KEY = "catraca-parceiro-local";

export const partnerHeaders = (key = PARTNER_KEY) => ({ "X-Api-Key": key });

/** Corpo válido, com um comprador que nenhum outro teste usa. */
export function newPurchaseBody(cardNumber = CARDS.approvedFast) {
  return { buyerEmail: newEmail(), cardNumber };
}
