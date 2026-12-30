"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { cancelEvent } from "@/app/_actions/event-actions";
import { NOT_CANCELLED } from "@/app/_lib/event-state";

type Props = { eventId: string; publicado: boolean };

/** Renderize em todos os estados do evento: a mensagem aparece depois que o botão sai. */
export function CancelarEvento({ eventId, publicado }: Props) {
  const [state, formAction, enviando] = useActionState(cancelEvent, NOT_CANCELLED);
  const [aberto, setAberto] = useState(false);
  // Falha já vista: quem fecha o diálogo e abre de novo não a encontra outra vez.
  const [dispensado, setDispensado] = useState(state);
  const botao = useRef<HTMLButtonElement>(null);
  const mensagem = useRef<HTMLDivElement>(null);

  // O botão que tinha o foco saiu da página; a mensagem o recebe.
  useEffect(() => mensagem.current?.focus(), [state]);

  if (state.cancelled) {
    return (
      <div ref={mensagem} tabIndex={-1} className="aviso ok" role="status">
        Evento cancelado
      </div>
    );
  }
  if (state.error && !state.failed) {
    return (
      <div ref={mensagem} tabIndex={-1} className="aviso nao" role="alert">
        {state.error}
      </div>
    );
  }
  if (!publicado) return null;

  function fechar() {
    setAberto(false);
    setDispensado(state);
    // O navegador já devolve o foco, menos no Safari, onde o clique não dá foco ao botão.
    botao.current?.focus();
  }

  return (
    <>
      <button ref={botao} type="button" className="btn risco" onClick={() => setAberto(true)}>
        Cancelar evento
      </button>
      {aberto && (
        <Confirmacao
          eventId={eventId}
          action={formAction}
          enviando={enviando}
          falha={!enviando && state !== dispensado ? state.error : null}
          onFechar={fechar}
        />
      )}
    </>
  );
}

type ConfirmacaoProps = {
  eventId: string;
  action: (formData: FormData) => void;
  enviando: boolean;
  falha: string | null;
  onFechar: () => void;
};

function Confirmacao({ eventId, action, enviando, falha, onFechar }: ConfirmacaoProps) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const confirmar = useRef<HTMLButtonElement>(null);
  const id = useId();

  // `showModal` prende o foco e o coloca no primeiro botão, "Manter evento".
  useEffect(() => dialogo.current?.showModal(), []);

  // O botão perdeu o foco ao ser desabilitado; a nova tentativa parte dele.
  useEffect(() => {
    if (falha) confirmar.current?.focus();
  }, [falha]);

  return (
    <dialog
      ref={dialogo}
      className="dialogo"
      aria-labelledby={`${id}-titulo`}
      aria-describedby={`${id}-texto`}
      // Durante o envio, Esc não fecha. `onCancel` cobre os navegadores sem `closedby`.
      closedby={enviando ? "none" : "closerequest"}
      onCancel={(event) => {
        if (enviando) event.preventDefault();
      }}
      onClose={onFechar}
    >
      <h2 id={`${id}-titulo`} className="titulo-2">
        Cancelar este evento?
      </h2>
      <p id={`${id}-texto`}>
        Os ingressos confirmados serão estornados e os pendentes, cancelados. Esta ação não pode ser
        desfeita.
      </p>
      {falha && (
        <div className="aviso nao" role="alert">
          {falha}
        </div>
      )}
      <form action={action} className="acoes">
        <input type="hidden" name="eventId" value={eventId} />
        <button
          type="button"
          className="btn sec"
          disabled={enviando}
          onClick={() => dialogo.current?.close()}
        >
          Manter evento
        </button>
        <button ref={confirmar} type="submit" className="btn perigo" disabled={enviando}>
          {enviando ? "Cancelando…" : "Cancelar evento"}
        </button>
      </form>
    </dialog>
  );
}
