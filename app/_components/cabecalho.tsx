import Link from "next/link";
import { logOut } from "@/app/_actions/account-actions";
import { getCurrentAccount } from "@/app/_lib/session";
import { BotaoEnvio } from "./botao-envio";

export async function Cabecalho() {
  const account = await getCurrentAccount();
  return (
    <header className="topo">
      <Link className="marca" href="/">
        <i aria-hidden="true" />
        Catraca
      </Link>
      {account ? (
        <>
          {account.role === "organizer" && <Link href="/organizador">Meus eventos</Link>}
          {account.role === "participant" && <Link href="/meus-ingressos">Meus ingressos</Link>}
          <span className="nome">{account.name}</span>
          <form action={logOut}>
            <BotaoEnvio className="sair">Sair</BotaoEnvio>
          </form>
        </>
      ) : (
        <>
          <Link href="/entrar">Entrar</Link>
          <Link href="/criar-conta">Criar conta</Link>
        </>
      )}
    </header>
  );
}
