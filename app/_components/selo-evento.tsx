import type { EventStatusName } from "@/src/domain/event/event-status.vo";

const SELOS: Record<EventStatusName, { classe: string; icone: string; rotulo: string }> = {
  draft: { classe: "neutro", icone: "—", rotulo: "Rascunho" },
  published: { classe: "ok", icone: "✓", rotulo: "Publicado" },
  cancelled: { classe: "nao", icone: "✕", rotulo: "Cancelado" },
};

export function SeloEvento({ status }: { status: EventStatusName }) {
  const { classe, icone, rotulo } = SELOS[status];
  return (
    <span className={`selo ${classe}`}>
      <span aria-hidden="true">{icone}</span>
      {rotulo}
    </span>
  );
}
