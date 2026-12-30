import Link from "next/link";

export default function AcessoRestrito() {
  return (
    <main className="pagina">
      <div className="cartao vazio">
        <h1 className="titulo-2">Acesso restrito a organizadores</h1>
        <Link href="/">Ver eventos à venda</Link>
      </div>
    </main>
  );
}
