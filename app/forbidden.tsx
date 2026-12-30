import Link from "next/link";

/** Organizador em uma ação de participantes. A área do organizador tem a sua própria página. */
export default function AcessoRestrito() {
  return (
    <main className="pagina">
      <div className="cartao vazio">
        <h1 className="titulo-2">Acesso restrito a participantes</h1>
        <Link href="/">Ver eventos à venda</Link>
      </div>
    </main>
  );
}
