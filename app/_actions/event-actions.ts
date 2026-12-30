"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import {
  readEventForm,
  toEventDetails,
  toEventFormState,
  toEventFormValues,
  type EventFormState,
} from "@/app/_lib/event-form";
import { readText } from "@/app/_lib/form-data";
import { requireOrganizer } from "@/app/_lib/session";
import { EventNotFoundError } from "@/src/domain/event/errors";
import { getDependencies } from "@/src/main";

/** Renova a página atual e descarta as que o navegador guardou, como a vitrine e a lista. */
function refreshPages(): void {
  revalidatePath("/", "layout");
}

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
    return toEventFormState(error, values);
  }
  refreshPages();
  return { values: toEventFormValues(stored), fieldErrors: {}, saved: true };
}

/** Devolve `true` quando o evento está publicado. */
export async function publishEvent(_previous: boolean, formData: FormData): Promise<boolean> {
  const eventId = readText(formData, "eventId");
  const { id: actorId } = await requireOrganizer(`/organizador/eventos/${eventId}`);

  try {
    await getDependencies().publishEvent.execute({ actorId, eventId });
  } catch (error) {
    if (error instanceof EventNotFoundError) notFound();
    throw error;
  }
  refreshPages();
  return true;
}
