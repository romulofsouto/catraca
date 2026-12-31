/**
 * Classe e código do erro, para o log, sem a mensagem: a do Drizzle e a do PostgreSQL
 * podem trazer os parâmetros da consulta, como o e-mail do comprador. Usa `name` porque o
 * build de produção encurta o nome das classes do projeto; nelas, o código identifica o erro.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "erro desconhecido";
  const { code } = (error.cause instanceof Error ? error.cause : error) as { code?: unknown };
  const suffix = typeof code === "string" ? ` (${code})` : "";
  return `${error.name}${suffix}`;
}
