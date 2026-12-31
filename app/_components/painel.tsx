import { toDashboardFigures } from "@/app/_lib/dashboard";
import type { EventDashboard } from "@/src/usecase/event/get-managed-event.dto";

export function Painel({ dashboard }: { dashboard: EventDashboard }) {
  return (
    <section className="cartao" aria-labelledby="painel-titulo">
      <h2 id="painel-titulo" className="titulo-2">
        Painel
      </h2>
      <div className="painel">
        {toDashboardFigures(dashboard).map(({ label, value, long }) => (
          <div key={label} className={long ? "num longo" : "num"}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <p className="corpo-pequeno suave">Recarregue a página para atualizar.</p>
    </section>
  );
}
