"use server";

import { notFound } from "next/navigation";
import { readText } from "@/app/_lib/form-data";
import {
  EMPTY_PURCHASE,
  readCardNumber,
  toPurchaseFormState,
  type PurchaseFormState,
} from "@/app/_lib/purchase-form";
import { refreshPages } from "@/app/_lib/refresh-pages";
import { requireParticipant } from "@/app/_lib/session";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import { getDependencies } from "@/src/main";

export async function purchaseTicket(
  _previous: PurchaseFormState,
  formData: FormData,
): Promise<PurchaseFormState> {
  const eventId = readText(formData, "eventId");
  const { id: accountId } = await requireParticipant(`/eventos/${eventId}`);

  let state: PurchaseFormState;
  try {
    const { code, status } = await getDependencies().purchaseTicket.execute({
      eventId,
      cardNumber: readCardNumber(formData),
      buyer: { channel: "showcase", accountId },
    });
    state = { ...EMPTY_PURCHASE, ticket: { code, status } };
  } catch (error) {
    if (error instanceof EventNotAvailableError) notFound();
    state = toPurchaseFormState(error);
  }
  // Um cartão recusado não muda as vagas, então não há o que renovar.
  if (!state.fieldError) refreshPages();
  return state;
}
