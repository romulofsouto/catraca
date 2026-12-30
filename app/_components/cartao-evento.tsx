import Link from "next/link";
import { formatCardDate } from "@/app/_lib/date-time";
import { formatPrice } from "@/app/_lib/money";
import type { EventOnSale } from "@/src/domain/event/event.queries";

/** O cartão inteiro é o link para a página do evento. */
export function CartaoEvento({ event }: { event: EventOnSale }) {
  const { day, month, time } = formatCardDate(event.startsAt);
  return (
    <Link className="evento" href={`/eventos/${event.id}`}>
      <div className="data">
        <b>{day}</b>
        {month}
      </div>
      <div className="info">
        <h2 className="titulo-2">{event.name}</h2>
        <p className="corpo-pequeno suave">
          {time} · {event.location}
        </p>
        <p className="rotulo">{formatPrice(event.priceCents)}</p>
        {event.availableSeats < 1 && (
          <span className="selo neutro">
            <span aria-hidden="true">—</span>
            Ingressos esgotados
          </span>
        )}
      </div>
    </Link>
  );
}
