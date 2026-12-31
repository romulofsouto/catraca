"use server";

import { notFound, redirect } from "next/navigation";
import { describeError } from "@/app/_lib/describe-error";
import {
  readEventForm,
  toEventDetails,
  toEventFormState,
  toEventFormValues,
  type EventFormState,
} from "@/app/_lib/event-form";
import {
  toCancelEventState,
  toStateRefusal,
  type CancelEventState,
  type PublishEventState,
} from "@/app/_lib/event-state";
import { readText } from "@/app/_lib/form-data";
import { refreshPages } from "@/app/_lib/refresh-pages";
import { requireOrganizer } from "@/app/_lib/session";
import { EventNotFoundError } from "@/src/domain/event/errors";
import { getDependencies } from "@/src/main";

export async function createEvent(
  _previous: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  const { id: actorId } = await requireOrganizer("/organizador/eventos/novo");
  const values = readEventForm(formData);

  let output;
  try {
    output = await getDependencies().createEvent.execute({ actorId, ...toEventDetails(values) });
  } catch (error) {
    return toEventFormState(error, values);
  }
  refreshPages();
  redirect(`/organizador/eventos/${output.eventId}`);
}

export async function editEvent(
  _previous: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  const eventId = readText(formData, "eventId");
  const { id: actorId } = await requireOrganizer(`/organizador/eventos/${eventId}`);
  const values = readEventForm(formData);

  let stored;
  try {
    stored = await getDependencies().editEvent.execute({
      actorId,
      eventId,
      ...toEventDetails(values),
    });
  } catch (error) {
    if (error instanceof EventNotFoundError) notFound();
    const state = toEventFormState(error, values);
    // A página foi aberta antes do cancelamento: leva-a ao estado atual.
    if (state.refusal) refreshPages();
    return state;
  }
  refreshPages();
  return { values: toEventFormValues(stored), fieldErrors: {}, saved: true, refusal: null };
}

export async function publishEvent(
  _previous: PublishEventState,
  formData: FormData,
): Promise<PublishEventState> {
  const eventId = readText(formData, "eventId");
  const { id: actorId } = await requireOrganizer(`/organizador/eventos/${eventId}`);

  let state: PublishEventState = { published: true, error: null };
  try {
    await getDependencies().publishEvent.execute({ actorId, eventId });
  } catch (error) {
    if (error instanceof EventNotFoundError) notFound();
    const refusal = toStateRefusal(error);
    if (!refusal) throw error;
    state = { published: false, error: refusal };
  }
  refreshPages();
  return state;
}

export async function cancelEvent(
  _previous: CancelEventState,
  formData: FormData,
): Promise<CancelEventState> {
  const eventId = readText(formData, "eventId");
  // Fora do `try`: o redirecionamento e o 403 são exceções e não podem virar a mensagem de falha.
  const { id: actorId } = await requireOrganizer(`/organizador/eventos/${eventId}`);

  let state: CancelEventState = { cancelled: true, error: null, failed: false };
  try {
    await getDependencies().cancelEvent.execute({ actorId, eventId });
  } catch (error) {
    if (error instanceof EventNotFoundError) notFound();
    state = toCancelEventState(error);
    if (state.failed) {
      console.error(`Falha ao cancelar o evento ${eventId}: ${describeError(error)}`);
      // Nada mudou: sem renovar a página, o diálogo continua aberto para outra tentativa.
      return state;
    }
  }
  refreshPages();
  return state;
}
