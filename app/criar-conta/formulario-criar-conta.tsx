"use client";

import { signUp } from "@/app/_actions/account-actions";
import { BotaoEnvio } from "@/app/_components/botao-envio";
import { Campo } from "@/app/_components/campo";
import { FormularioConta } from "@/app/_components/formulario-conta";

export function FormularioCriarConta({ voltar }: { voltar: string | null }) {
  return (
    <FormularioConta action={signUp} voltar={voltar}>
      {({ values, fieldErrors }) => (
        <>
          <Campo
            name="name"
            rotulo="Nome"
            type="text"
            autoComplete="name"
            defaultValue={values.name}
            erro={fieldErrors.name}
          />
          <Campo
            name="email"
            rotulo="E-mail"
            type="email"
            autoComplete="email"
            defaultValue={values.email}
            erro={fieldErrors.email}
          />
          <Campo
            name="password"
            rotulo="Senha"
            type="password"
            autoComplete="new-password"
            ajuda="De 8 a 72 caracteres."
            erro={fieldErrors.password}
          />
          <BotaoEnvio enviando="Criando conta…">Criar conta</BotaoEnvio>
        </>
      )}
    </FormularioConta>
  );
}
