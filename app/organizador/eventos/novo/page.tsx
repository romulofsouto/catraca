import type { Metadata } from "next";
import { createEvent } from "@/app/_actions/event-actions";
import { BotaoEnvio } from "@/app/_components/botao-envio";
import { FormularioEvento } from "@/app/_components/formulario-evento";
import { EMPTY_EVENT_VALUES } from "@/app/_lib/event-form";
import { requireOrganizer } from "@/app/_lib/session";

export const metadata: Metadata = { title: "Novo evento" };

export default async function NovoEventoPage() {
  await requireOrganizer("/organizador/eventos/novo");
  return (
    <main className="pagina estreita">
      <h1 className="titulo-1">Novo evento</h1>
      <FormularioEvento action={createEvent} values={EMPTY_EVENT_VALUES}>
        <BotaoEnvio enviando="Criando evento…">Criar evento</BotaoEnvio>
      </FormularioEvento>
    </main>
  );
}
