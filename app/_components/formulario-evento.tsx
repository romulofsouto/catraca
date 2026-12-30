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
  /** Botão de envio. */
  children: ReactNode;
};

/** Campos do evento, comuns à criação e à edição. */
export function FormularioEvento({ action, values: initial, eventId, titulo, children }: Props) {
  const [{ values, fieldErrors, saved }, formAction] = useActionState(action, {
    values: initial,
    fieldErrors: {},
    saved: false,
  });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }, [fieldErrors]);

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
