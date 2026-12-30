import type { Metadata } from "next";
import Link from "next/link";
import { SeloEvento } from "@/app/_components/selo-evento";
import { formatDateTime } from "@/app/_lib/date-time";
import { requireOrganizer } from "@/app/_lib/session";
import { getDependencies } from "@/src/main";

export const metadata: Metadata = { title: "Meus eventos" };

export default async function OrganizadorPage() {
  const { id: actorId } = await requireOrganizer("/organizador");
  const events = await getDependencies().listOwnedEvents.execute({ actorId });
  return (
    <main className="pagina">
      <div className="cab">
        <h1 className="titulo-1">Meus eventos</h1>
        <Link className="btn" href="/organizador/eventos/novo">
          Novo evento
        </Link>
      </div>
      {events.length === 0 ? (
        <div className="cartao vazio">
          <p className="titulo-2">Você ainda não criou eventos</p>
        </div>
      ) : (
        <div className="pilha">
          {events.map((event) => (
            <Link key={event.id} className="cartao" href={`/organizador/eventos/${event.id}`}>
              <div className="cab">
                <div>
                  <h2 className="titulo-2">{event.name}</h2>
                  <p className="corpo-pequeno suave">{formatDateTime(event.startsAt)}</p>
                </div>
                <SeloEvento status={event.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
