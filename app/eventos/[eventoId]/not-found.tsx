import Link from "next/link";

export default function EventoIndisponivel() {
  return (
    <main className="pagina">
      <div className="cartao vazio">
        <h1 className="titulo-2">Evento indisponível</h1>
        <Link href="/">Ver eventos à venda</Link>
      </div>
    </main>
  );
}
