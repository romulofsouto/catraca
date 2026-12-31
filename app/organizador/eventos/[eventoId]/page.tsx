import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { editEvent } from "@/app/_actions/event-actions";
import { BotaoEnvio } from "@/app/_components/botao-envio";
import { CancelarEvento } from "@/app/_components/cancelar-evento";
import { CheckIn } from "@/app/_components/check-in";
import { FormularioEvento } from "@/app/_components/formulario-evento";
import { Painel } from "@/app/_components/painel";
import { PublicarEvento } from "@/app/_components/publicar-evento";
import { SeloEvento } from "@/app/_components/selo-evento";
import { toEventFormValues } from "@/app/_lib/event-form";
import { requireOrganizer } from "@/app/_lib/session";
import { EventNotFoundError } from "@/src/domain/event/errors";
import { getDependencies } from "@/src/main";

// Título fixo: uma página recusada nunca leva o nome do evento.
export const metadata: Metadata = { title: "Gerenciar evento" };

async function getEvent(actorId: string, eventId: string) {
  try {
    return await getDependencies().getManagedEvent.execute({ actorId, eventId });
  } catch (error) {
    if (error instanceof EventNotFoundError) notFound();
    throw error;
  }
}

export default async function GerenciarEventoPage({
  params,
}: PageProps<"/organizador/eventos/[eventoId]">) {
  const { eventoId } = await params;
  const { id: actorId } = await requireOrganizer(`/organizador/eventos/${eventoId}`);
  const event = await getEvent(actorId, eventoId);
  const cancelado = event.status === "cancelled";
  // Os quatro componentes com ações ficam montados em qualquer estado: a página se renova depois
  // de cada uma, e desmontá-los apagaria a mensagem que a pessoa precisa ler. Por isso, a coluna
  // do check-in e do painel existe sempre e, sem o formulário, o contêiner só troca de classe.
  return (
    <main className="pagina">
      <div className="cab">
        <div className="pilha junta">
          <h1 className="titulo-1">{event.name}</h1>
          <SeloEvento status={event.status} />
        </div>
        <div className="cab">
          <PublicarEvento eventId={event.id} status={event.status} />
          <CancelarEvento eventId={event.id} publicado={event.status === "published"} />
        </div>
      </div>
      <div className={cancelado ? "pilha" : "grade lado"}>
        <div className="pilha">
          <CheckIn eventId={event.id} />
          <Painel dashboard={event.dashboard} />
        </div>
        <FormularioEvento
          action={editEvent}
          values={toEventFormValues(event)}
          eventId={event.id}
          titulo="Dados do evento"
          cancelado={cancelado}
        >
          <BotaoEnvio className="btn sec" enviando="Salvando…">
            Salvar alterações
          </BotaoEnvio>
        </FormularioEvento>
      </div>
    </main>
  );
}
