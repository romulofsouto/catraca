import { InvalidCardNumberError, SoldOutError } from "@/src/domain/ticket/errors";
import { readText } from "./form-data";

/** O número do cartão nunca faz parte do estado devolvido. */
export type PurchaseFormState = {
  ticket: { code: string; status: "pending" } | null;
  fieldError: string | null;
  soldOut: boolean;
};

export const EMPTY_PURCHASE: PurchaseFormState = { ticket: null, fieldError: null, soldOut: false };

/** A pessoa pode digitar o número em blocos; o domínio só aceita os 16 dígitos juntos. */
export function readCardNumber(formData: FormData): string {
  return readText(formData, "cardNumber").replace(/\s/g, "");
}

/** Traduz as recusas conhecidas; qualquer outro erro segue adiante. */
export function toPurchaseFormState(error: unknown): PurchaseFormState {
  if (error instanceof InvalidCardNumberError) {
    return { ...EMPTY_PURCHASE, fieldError: "O número do cartão deve ter 16 dígitos" };
  }
  if (error instanceof SoldOutError) return { ...EMPTY_PURCHASE, soldOut: true };
  throw error;
}
