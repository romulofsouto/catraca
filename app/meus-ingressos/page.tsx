import type { Metadata } from "next";
import Link from "next/link";
import { Ingresso } from "@/app/_components/ingresso";
import { formatDateTime } from "@/app/_lib/date-time";
import { requireParticipant } from "@/app/_lib/session";
import { getDependencies } from "@/src/main";

export const metadata: Metadata = { title: "Meus ingressos" };

export default async function MeusIngressosPage() {
  const { id: actorId } = await requireParticipant("/meus-ingressos");
  const tickets = await getDependencies().listPurchasedTickets.execute({ actorId });
  return (
    <main className="pagina">
      <h1 className="titulo-1">Meus ingressos</h1>
      {tickets.length === 0 ? (
        <div className="cartao vazio">
          <p className="titulo-2">Você ainda não comprou ingressos</p>
          <Link className="btn" href="/">
            Ver eventos à venda
          </Link>
        </div>
      ) : (
        <>
          <p className="corpo-pequeno suave">Recarregue a página para atualizar.</p>
          <div className="grade c3">
            {tickets.map((ticket) => (
              <Ingresso
                key={ticket.code}
                evento={ticket.eventName}
                data={formatDateTime(ticket.startsAt)}
                codigo={ticket.code}
                status={ticket.status}
              />
            ))}
          </div>
        </>
      )}
    </main>
  );
}
