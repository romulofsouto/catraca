import type { TicketStatusName } from "@/src/domain/ticket/ticket-status.vo";

const SELOS: Record<TicketStatusName, { classe: string; icone: string; rotulo: string }> = {
  pending: { classe: "pend", icone: "◷", rotulo: "pendente" },
  confirmed: { classe: "ok", icone: "✓", rotulo: "confirmado" },
  declined: { classe: "nao", icone: "✕", rotulo: "recusado" },
  cancelled: { classe: "neutro", icone: "—", rotulo: "cancelado" },
  refunded: { classe: "est", icone: "↺", rotulo: "estornado" },
};

export function SeloIngresso({ status }: { status: TicketStatusName }) {
  const { classe, icone, rotulo } = SELOS[status];
  return (
    <span className={`selo ${classe}`}>
      <span aria-hidden="true">{icone}</span>
      {rotulo}
    </span>
  );
}
