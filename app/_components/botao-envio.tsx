"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

type Props = {
  children: ReactNode;
  /** Rótulo no gerúndio, mostrado durante o envio. */
  enviando?: string;
  className?: string;
};

export function BotaoEnvio({ children, enviando, className = "btn bloco" }: Props) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending && enviando ? enviando : children}
    </button>
  );
}
