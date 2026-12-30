"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { purchaseTicket } from "@/app/_actions/ticket-actions";
import { EMPTY_PURCHASE } from "@/app/_lib/purchase-form";
import { BotaoEnvio } from "./botao-envio";
import { Campo } from "./campo";
import { Ingresso } from "./ingresso";

type Props = {
  eventId: string;
  evento: string;
  data: string;
  /** Se há vaga ou não. O número de vagas nunca chega ao navegador. */
  esgotado: boolean;
};

/**
 * Renderize para todo participante, mesmo sem vagas: a página se renova depois
 * da compra, e quem levou a última vaga precisa continuar vendo o código.
 */
export function ComprarIngresso(props: Props) {
  // Cada compra é uma montagem nova: "Comprar outro ingresso" volta ao formulário vazio.
  const [compra, setCompra] = useState(0);
  return (
    <Compra
      key={compra}
      {...props}
      focar={compra > 0}
      onComprarOutro={() => setCompra(compra + 1)}
    />
  );
}

type CompraProps = Props & { focar: boolean; onComprarOutro: () => void };

function Compra({ eventId, evento, data, esgotado, focar, onComprarOutro }: CompraProps) {
  const [state, formAction] = useActionState(purchaseTicket, EMPTY_PURCHASE);
  // O servidor não devolve o número; ele fica só aqui, para sobreviver a uma recusa.
  const [cartao, setCartao] = useState("");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.fieldError) form.current?.querySelector<HTMLInputElement>("#cardNumber")?.focus();
  }, [state]);

  if (state.ticket) {
    return (
      <div className="pilha">
        <div className="aviso info" role="status">
          Compra registrada. O pagamento está em análise.
        </div>
        <Ingresso
          evento={evento}
          data={data}
          codigo={state.ticket.code}
          status={state.ticket.status}
        />
        <Link className="btn sec" href="/meus-ingressos">
          Ver meus ingressos
        </Link>
        <button type="button" className="btn sec" onClick={onComprarOutro}>
          Comprar outro ingresso
        </button>
      </div>
    );
  }

  if (state.soldOut || esgotado) {
    return (
      <div className="aviso info" role="status">
        Ingressos esgotados
      </div>
    );
  }

  return (
    <form ref={form} action={formAction} className="cartao" noValidate>
      <input type="hidden" name="eventId" value={eventId} />
      <Campo
        name="cardNumber"
        rotulo="Número do cartão"
        type="text"
        inputMode="numeric"
        autoComplete="cc-number"
        enterKeyHint="done"
        ajuda="16 dígitos. Pagamento simulado."
        value={cartao}
        onChange={(event) => setCartao(event.target.value)}
        autoFocus={focar}
        erro={state.fieldError ?? undefined}
      />
      <BotaoEnvio enviando="Comprando…">Comprar</BotaoEnvio>
    </form>
  );
}
