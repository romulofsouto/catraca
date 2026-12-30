// Todas as datas do produto são digitadas e mostradas neste fuso, seja qual for o do aparelho.
const TIME_ZONE = "America/Sao_Paulo";

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;

const NUMERIC = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const DISPLAY = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function partsOf(format: Intl.DateTimeFormat, date: Date) {
  return Object.fromEntries(
    format.formatToParts(date).map(({ type, value }) => [type, value]),
  ) as Record<Intl.DateTimeFormatPartTypes, string>;
}

/** Data e hora de São Paulo, no formato `YYYY-MM-DDTHH:mm:ss`. */
function toLocalText(date: Date): string {
  const { year, month, day, hour, minute, second } = partsOf(NUMERIC, date);
  return `${year.padStart(4, "0")}-${month}-${day}T${hour}:${minute}:${second}`;
}

/** Diferença entre o relógio de São Paulo e o UTC naquele instante. */
function offsetAt(time: number): number {
  return Date.parse(`${toLocalText(new Date(time))}Z`) - time;
}

/**
 * Lê o valor de um campo `datetime-local` como horário de São Paulo. Formato
 * errado ou data que não existe no calendário resultam em uma data inválida.
 */
export function parseLocalDateTime(raw: string): Date {
  if (!LOCAL_DATE_TIME.test(raw)) return new Date(Number.NaN);
  const asUtc = Date.parse(`${raw}Z`);
  // O JavaScript aceita 30 de fevereiro e 24:00, trocando-os por outra data.
  if (Number.isNaN(asUtc) || !new Date(asUtc).toISOString().startsWith(raw)) return new Date(Number.NaN);

  // A segunda leitura acerta o horário perto de uma mudança de fuso.
  const guess = asUtc - offsetAt(asUtc);
  const date = new Date(asUtc - offsetAt(guess));
  // O banco não lê o formato que o JavaScript usa a partir do ano 10000.
  return date.getUTCFullYear() > 9999 ? new Date(Number.NaN) : date;
}

/** Valor para um campo `datetime-local`; os segundos só aparecem se existirem. */
export function toLocalDateTime(date: Date): string {
  return toLocalText(date).replace(/:00$/, "");
}

/** Por exemplo, `sáb., 16 jan. 2027, 21:00`. */
export function formatDateTime(date: Date): string {
  const { weekday, day, month, year, hour, minute } = partsOf(DISPLAY, date);
  return `${weekday}, ${day} ${month} ${year}, ${hour}:${minute}`;
}

/** Partes do cartão da vitrine: `16`, `jan` e `sáb., 21:00`. */
export function formatCardDate(date: Date): { day: string; month: string; time: string } {
  const { weekday, day, month, hour, minute } = partsOf(DISPLAY, date);
  return { day, month: month.replace(".", ""), time: `${weekday}, ${hour}:${minute}` };
}

/** ISO 8601 com o deslocamento de São Paulo naquele instante: `2030-06-15T21:00:00-03:00`. */
export function toOffsetDateTime(date: Date): string {
  const local = toLocalText(date);
  // O texto local não tem milissegundos; o arredondamento descarta essa diferença.
  const minutes = Math.round((Date.parse(`${local}Z`) - date.getTime()) / 60_000);
  const [hours, rest] = [Math.trunc(Math.abs(minutes) / 60), Math.abs(minutes) % 60];
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${local}${minutes < 0 ? "-" : "+"}${pad(hours)}:${pad(rest)}`;
}
