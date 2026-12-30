import { connection } from "next/server";
import { CartaoEvento } from "@/app/_components/cartao-evento";
import { getDependencies } from "@/src/main";

export default async function HomePage() {
  // Os eventos vêm do banco a cada visita; sem isto, `next build` tentaria lê-los.
  await connection();
  const events = await getDependencies().listEventsOnSale.execute();
  return (
    <main className="pagina">
      <h1 className="titulo-1">Eventos à venda</h1>
      {events.length === 0 ? (
        <div className="cartao vazio">
          <p className="titulo-2">Nenhum evento à venda no momento</p>
        </div>
      ) : (
        <div className="grade c3">
          {events.map((event) => (
            <CartaoEvento key={event.id} event={event} />
          ))}
        </div>
      )}
    </main>
  );
}
