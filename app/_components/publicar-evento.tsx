"use client";

import { useActionState } from "react";
import { publishEvent } from "@/app/_actions/event-actions";
import { BotaoEnvio } from "./botao-envio";

type Props = { eventId: string; rascunho: boolean };

/** Renderize em todos os estados do evento: a mensagem aparece depois que o botão sai. */
export function PublicarEvento({ eventId, rascunho }: Props) {
  const [publicado, formAction] = useActionState(publishEvent, false);

  if (publicado) {
    return (
      <div className="aviso ok" role="status">
        Evento publicado
      </div>
    );
  }
  if (!rascunho) return null;
  return (
    <form action={formAction}>
      <input type="hidden" name="eventId" value={eventId} />
      <BotaoEnvio className="btn" enviando="Publicando…">
        Publicar
      </BotaoEnvio>
    </form>
  );
}
