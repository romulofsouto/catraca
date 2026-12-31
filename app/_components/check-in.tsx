"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { checkInTicket } from "@/app/_actions/event-actions";
import { NOT_CHECKED, type CheckInState } from "@/app/_lib/check-in-form";
import { BotaoEnvio } from "./botao-envio";

type Props = { eventId: string };

/** Renderize em todos os estados do evento: em um cancelado, a resposta é a recusa. */
export function CheckIn({ eventId }: Props) {
  const [state, formAction, validando] = useActionState(checkInTicket, NOT_CHECKED);
  const campo = useRef<HTMLInputElement>(null);
  const id = useId();

  // Depois de cada tentativa, o campo fica pronto para a próxima pessoa ou correção.
  useEffect(() => {
    if (state !== NOT_CHECKED) campo.current?.focus();
  }, [state]);

  // Durante a conferência, a resposta anterior sai da tela. Isso também recria o conteúdo
  // a cada tentativa, e o leitor de tela anuncia duas respostas iguais.
  const { answer, fieldError, failure } = validando ? NOT_CHECKED : state;

  return (
    <section className="cartao" aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`} className="titulo-2">
        Check-in
      </h2>
      <form action={formAction} className="campo" noValidate>
        <input type="hidden" name="eventId" value={eventId} />
        <label htmlFor={`${id}-codigo`}>Código do ingresso</label>
        <div className="linha">
          {/* Só leitura, e não desabilitado, para manter o foco e o teclado do celular. */}
          <input
            ref={campo}
            id={`${id}-codigo`}
            name="code"
            type="text"
            className="cod"
            maxLength={12}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            readOnly={validando}
            defaultValue={state.typedCode}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? `${id}-erro` : undefined}
          />
          <BotaoEnvio className="btn" enviando="Validando…">
            Validar
          </BotaoEnvio>
        </div>
        {fieldError && (
          <span className="erro" id={`${id}-erro`}>
            {fieldError}
          </span>
        )}
      </form>
      {failure && (
        <div className="aviso nao" role="alert">
          {failure}
        </div>
      )}
      <div role="status">{answer && <Resultado {...answer} />}</div>
    </section>
  );
}

function Resultado({ admitted, message, code }: NonNullable<CheckInState["answer"]>) {
  return (
    <div className={`checkin ${admitted ? "ok" : "nao"}`}>
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d={admitted ? "M5 13l4 4L19 7" : "M6 6l12 12M18 6L6 18"} />
      </svg>
      <div className="pilha junta">
        <span>{message}</span>
        <span className="codigo-ingresso">{code}</span>
      </div>
    </div>
  );
}
