"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { EventFormState, EventFormValues } from "@/app/_lib/event-form";
import { Campo } from "./campo";

type Props = {
  action: (previous: EventFormState, formData: FormData) => Promise<EventFormState>;
  values: EventFormValues;
  /** Presente só na edição. */
  eventId?: string;
  titulo?: string;
  /** Um evento cancelado não tem formulário, só a mensagem de uma edição recusada. */
  cancelado?: boolean;
  /** Botão de envio. */
  children: ReactNode;
};

/**
 * Campos do evento, comuns à criação e à edição. Na edição, renderize em todos
 * os estados do evento: a mensagem aparece depois que o formulário sai.
 */
export function FormularioEvento({
  action,
  values: initial,
  eventId,
  titulo,
  cancelado = false,
  children,
}: Props) {
  const [{ values, fieldErrors, saved, refusal }, formAction] = useActionState(action, {
    values: initial,
    fieldErrors: {},
    saved: false,
    refusal: null,
  });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }, [fieldErrors]);

  if (refusal) {
    return (
      <div className="aviso nao" role="alert">
        {refusal}
      </div>
    );
  }
  if (cancelado) return null;

  return (
    <form ref={form} action={formAction} className="cartao" noValidate>
      {titulo && <h2 className="titulo-2">{titulo}</h2>}
      {eventId && <input type="hidden" name="eventId" value={eventId} />}
      <Campo
        name="name"
        rotulo="Nome"
        type="text"
        autoComplete="off"
        defaultValue={values.name}
        erro={fieldErrors.name}
      />
      <Campo
        name="startsAt"
        rotulo="Início"
        type="datetime-local"
        ajuda="Horário de Brasília"
        defaultValue={values.startsAt}
        erro={fieldErrors.startsAt}
      />
      <Campo
        name="location"
        rotulo="Local"
        type="text"
        autoComplete="off"
        defaultValue={values.location}
        erro={fieldErrors.location}
      />
      <Campo
        name="capacity"
        rotulo="Lotação"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        defaultValue={values.capacity}
        erro={fieldErrors.capacity}
      />
      <Campo
        name="price"
        rotulo="Preço (R$)"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={values.price}
        erro={fieldErrors.price}
      />
      {saved && (
        <div className="aviso ok" role="status">
          Alterações salvas
        </div>
      )}
      {children}
    </form>
  );
}
