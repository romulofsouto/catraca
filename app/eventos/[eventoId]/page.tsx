import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDateTime } from "@/app/_lib/date-time";
import { formatPrice } from "@/app/_lib/money";
import { EventNotAvailableError } from "@/src/domain/event/errors";
import { getDependencies } from "@/src/main";

// Título fixo: uma página recusada nunca leva o nome do evento.
export const metadata: Metadata = { title: "Evento" };

async function getEvent(eventId: string) {
  try {
    return await getDependencies().getEventOnSale.execute({ eventId });
  } catch (error) {
    if (error instanceof EventNotAvailableError) notFound();
    throw error;
  }
}

export default async function EventoPage({ params }: PageProps<"/eventos/[eventoId]">) {
  const { eventoId } = await params;
  const event = await getEvent(eventoId);
  return (
    <main className="pagina">
      <div className="pilha">
        <h1 className="display">{event.name}</h1>
        <p>
          {formatDateTime(event.startsAt)}
          <br />
          {event.location}
        </p>
        <p className="titulo-2">{formatPrice(event.priceCents)}</p>
      </div>
    </main>
  );
}
