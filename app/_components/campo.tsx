import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "id"> & {
  name: string;
  rotulo: string;
  ajuda?: string;
  erro?: string;
};

export function Campo({ name, rotulo, ajuda, erro, ...input }: Props) {
  const ajudaId = ajuda && `${name}-ajuda`;
  const erroId = erro && `${name}-erro`;
  return (
    <div className="campo">
      <label htmlFor={name}>{rotulo}</label>
      <input
        {...input}
        id={name}
        name={name}
        aria-invalid={erro ? true : undefined}
        aria-describedby={[erroId, ajudaId].filter(Boolean).join(" ") || undefined}
      />
      {erro && (
        <span className="erro" id={erroId}>
          {erro}
        </span>
      )}
      {ajuda && (
        <span className="ajuda" id={ajudaId}>
          {ajuda}
        </span>
      )}
    </div>
  );
}
