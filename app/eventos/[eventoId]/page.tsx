import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ComprarIngresso } from "@/app/_components/comprar-ingresso";
import { formatDateTime } from "@/app/_lib/date-time";
import { formatPrice } from "@/app/_lib/money";
import { loginPath } from "@/app/_lib/return-path";
import { getCurrentAccount } from "@/app/_lib/session";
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
  const account = await getCurrentAccount();
  const data = formatDateTime(event.startsAt);
  const esgotado = event.availableSeats < 1;
  return (
    <main className="pagina">
      <div className="grade lado">
        <div className="pilha">
          <h1 className="display">{event.name}</h1>
          <p>
            {data}
            <br />
            {event.location}
          </p>
          <p className="titulo-2">{formatPrice(event.priceCents)}</p>
        </div>
        {account?.role === "participant" ? (
          <ComprarIngresso
            eventId={event.id}
            evento={event.name}
            data={data}
            esgotado={esgotado}
          />
        ) : esgotado ? (
          <div className="aviso info">Ingressos esgotados</div>
        ) : (
          !account && (
            <div className="cartao">
              <Link className="btn bloco" href={loginPath(`/eventos/${event.id}`)}>
                Entrar para comprar
              </Link>
            </div>
          )
        )}
      </div>
    </main>
  );
}
