"use client";

import { useActionState } from "react";
import { publishEvent } from "@/app/_actions/event-actions";
import { NOT_PUBLISHED } from "@/app/_lib/event-state";
import type { EventStatusName } from "@/src/domain/event/event-status.vo";
import { BotaoEnvio } from "./botao-envio";

type Props = { eventId: string; status: EventStatusName };

/** Renderize em todos os estados do evento: a mensagem aparece depois que o botão sai. */
export function PublicarEvento({ eventId, status }: Props) {
  const [{ published, error }, formAction] = useActionState(publishEvent, NOT_PUBLISHED);

  if (error) {
    return (
      <div className="aviso nao" role="alert">
        {error}
      </div>
    );
  }
  // Publicado e cancelado na mesma visita: a mensagem que vale é a do cancelamento.
  if (status === "cancelled") return null;
  if (published) {
    return (
      <div className="aviso ok" role="status">
        Evento publicado
      </div>
    );
  }
  if (status !== "draft") return null;
  return (
    <form action={formAction}>
      <input type="hidden" name="eventId" value={eventId} />
      <BotaoEnvio className="btn" enviando="Publicando…">
        Publicar
      </BotaoEnvio>
    </form>
  );
}
