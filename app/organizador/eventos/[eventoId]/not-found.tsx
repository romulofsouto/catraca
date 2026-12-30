import Link from "next/link";

export default function EventoNaoEncontrado() {
  return (
    <main className="pagina">
      <div className="cartao vazio">
        <h1 className="titulo-2">Evento não encontrado</h1>
        <Link href="/organizador">Voltar para meus eventos</Link>
      </div>
    </main>
  );
}
