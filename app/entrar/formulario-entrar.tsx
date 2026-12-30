"use client";

import Link from "next/link";
import { logIn } from "@/app/_actions/account-actions";
import { BotaoEnvio } from "@/app/_components/botao-envio";
import { Campo } from "@/app/_components/campo";
import { FormularioConta } from "@/app/_components/formulario-conta";
import { withReturnPath } from "@/app/_lib/return-path";

export function FormularioEntrar({ voltar }: { voltar: string | null }) {
  return (
    <FormularioConta action={logIn} voltar={voltar}>
      {({ values }) => (
        <>
          <Campo
            name="email"
            rotulo="E-mail"
            type="email"
            autoComplete="email"
            defaultValue={values.email}
          />
          <Campo name="password" rotulo="Senha" type="password" autoComplete="current-password" />
          <BotaoEnvio enviando="Entrando…">Entrar</BotaoEnvio>
          <p className="corpo-pequeno">
            Não tem conta? <Link href={withReturnPath("/criar-conta", voltar)}>Criar conta</Link>
          </p>
        </>
      )}
    </FormularioConta>
  );
}
