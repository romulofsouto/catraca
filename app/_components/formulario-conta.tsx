"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { EMPTY_ACCOUNT_FORM, type AccountFormState } from "@/app/_lib/account-form";

type Props = {
  action: (previous: AccountFormState, formData: FormData) => Promise<AccountFormState>;
  voltar: string | null;
  children: (state: AccountFormState) => ReactNode;
};

/** Estado, aviso geral e foco após erro, comuns às telas de entrar e criar conta. */
export function FormularioConta({ action, voltar, children }: Props) {
  const [state, formAction] = useActionState(action, EMPTY_ACCOUNT_FORM);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    // Sem campo inválido, a pessoa continua pela senha, que é sempre apagada.
    const target = state.formError ? '[name="password"]' : '[aria-invalid="true"]';
    form.current?.querySelector<HTMLInputElement>(target)?.focus();
  }, [state]);

  return (
    <form ref={form} action={formAction} className="cartao" noValidate>
      {state.formError && (
        <div className="aviso nao" role="alert">
          {state.formError}
        </div>
      )}
      {voltar && <input type="hidden" name="voltar" value={voltar} />}
      {children(state)}
    </form>
  );
}
