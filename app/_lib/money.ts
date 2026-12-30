// `100`, `100,00` e `1.234,50`: ponto a cada três algarismos, ou nenhum ponto.
const BRAZILIAN = /^(\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/;
// `100.00`: um preço tem no máximo duas casas, então `1.234` é o milhar do formato acima.
const WITH_DECIMAL_POINT = /^(\d+)\.(\d{1,2})$/;

const REAIS = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Converte o preço digitado em centavos; `NaN` se não puder ser lido. */
export function parsePrice(raw: string): number {
  const match = BRAZILIAN.exec(raw.trim()) ?? WITH_DECIMAL_POINT.exec(raw.trim());
  if (!match) return Number.NaN;
  const [, reais, cents = ""] = match;
  return Number(reais.replaceAll(".", "")) * 100 + Number(cents.padEnd(2, "0"));
}

/** Valor para o campo de preço, por exemplo `1.000,00`. */
export function toPriceText(cents: number): string {
  return REAIS.format(cents / 100);
}

/** Por exemplo, `R$ 1.000,00`, com um espaço comum. */
export function formatPrice(cents: number): string {
  return `R$ ${toPriceText(cents)}`;
}
