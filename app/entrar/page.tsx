import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { homeOf, parseReturnPath } from "@/app/_lib/return-path";
import { getCurrentAccount } from "@/app/_lib/session";
import { FormularioEntrar } from "./formulario-entrar";

export const metadata: Metadata = { title: "Entrar" };

export default async function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  const account = await getCurrentAccount();
  if (account) redirect(homeOf(account.role));

  const { voltar } = await searchParams;
  return (
    <main className="pagina estreita">
      <h1 className="titulo-1">Entrar</h1>
      <FormularioEntrar voltar={parseReturnPath(voltar)} />
    </main>
  );
}
