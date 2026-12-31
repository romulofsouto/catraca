import type { EventDashboard } from "@/src/usecase/event/get-managed-event.dto";
import { formatPrice } from "./money";

export type DashboardFigure = {
  label: string;
  value: string;
  /** Não cabe ao lado de outro número e ocupa a linha toda. */
  long: boolean;
};

const LONGEST_SHORT_VALUE = 9;
const COUNT = new Intl.NumberFormat("pt-BR");

/** Os 6 números da regra R12, na ordem em que aparecem. */
export function toDashboardFigures(dashboard: EventDashboard): DashboardFigure[] {
  return [
    ["Confirmados", COUNT.format(dashboard.confirmed)],
    ["Pendentes", COUNT.format(dashboard.pending)],
    ["Check-ins", COUNT.format(dashboard.checkedIn)],
    ["Vagas disponíveis", COUNT.format(dashboard.availableSeats)],
    ["Receita", formatPrice(dashboard.revenueCents)],
    ["Estornados", COUNT.format(dashboard.refunded)],
  ].map(([label, value]) => ({ label, value, long: value.length > LONGEST_SHORT_VALUE }));
}
