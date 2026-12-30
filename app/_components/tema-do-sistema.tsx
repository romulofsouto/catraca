"use client";

import { useLayoutEffect } from "react";

const DARK = "(prefers-color-scheme: dark)";

/**
 * O script do layout cobre a primeira pintura. O React, ao remontar `<html>`
 * (depois de entrar, sair ou receber 403), apaga o atributo; aqui ele volta
 * antes de a tela ser pintada. Também acompanha a troca de tema do sistema.
 */
export function TemaDoSistema() {
  useLayoutEffect(() => {
    const dark = matchMedia(DARK);
    const apply = () => {
      document.documentElement.dataset.theme = dark.matches ? "dark" : "light";
    };
    apply();
    dark.addEventListener("change", apply);
    return () => dark.removeEventListener("change", apply);
  }, []);
  return null;
}
