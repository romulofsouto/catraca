import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { homeOf, parseReturnPath } from "@/app/_lib/return-path";
import { getCurrentAccount } from "@/app/_lib/session";
import { FormularioCriarConta } from "./formulario-criar-conta";

export const metadata: Metadata = { title: "Criar conta" };

export default async function CriarContaPage({ searchParams }: PageProps<"/criar-conta">) {
  const account = await getCurrentAccount();
  if (account) redirect(homeOf(account.role));

  const { voltar } = await searchParams;
  return (
    <main className="pagina estreita">
      <h1 className="titulo-1">Criar conta</h1>
      <FormularioCriarConta voltar={parseReturnPath(voltar)} />
    </main>
  );
}
