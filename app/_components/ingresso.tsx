import type { TicketStatusName } from "@/src/domain/ticket/ticket-status.vo";
import { SeloIngresso } from "./selo-ingresso";

type Props = {
  evento: string;
  /** Data já formatada no horário de São Paulo. */
  data: string;
  codigo: string;
  status: TicketStatusName;
};

export function Ingresso({ evento, data, codigo, status }: Props) {
  return (
    <article className="ingresso">
      <div className="corpo-ing">
        <h2 className="titulo-2">{evento}</h2>
        <p className="corpo-pequeno suave">{data}</p>
      </div>
      <div className="canhoto">
        <span className="codigo-ingresso">{codigo}</span>
        <SeloIngresso status={status} />
      </div>
    </article>
  );
}
