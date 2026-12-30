import type { AccountRoleName } from "@/src/domain/account/account-role.vo";

const ORGANIZER_AREA = "/organizador";
const PARTICIPANT_LIST = "/meus-ingressos";
const LOGIN_PATH = "/entrar";
// Só serve para resolver caminhos; nunca é acessado.
const BASE = "http://catraca.invalid";

/** Devolve o caminho normalizado, ou `null` se não for uma página deste produto. */
export function parseReturnPath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  // O segundo teste cobre caminhos como `/.//site`, que viram `//site` ao normalizar.
  if (url.origin !== BASE || url.pathname.startsWith("//")) return null;
  return url.pathname + url.search + url.hash;
}

export function homeOf(role: AccountRoleName): string {
  return role === "organizer" ? ORGANIZER_AREA : "/";
}

function isInside(pathname: string, area: string): boolean {
  return pathname === area || pathname.startsWith(`${area}/`);
}

/** Página aberta depois de entrar: a que exigiu login, se for permitida, ou a inicial do papel. */
export function destinationAfterLogin(role: AccountRoleName, voltar: unknown): string {
  const path = parseReturnPath(voltar);
  if (!path) return homeOf(role);

  const { pathname } = new URL(path, BASE);
  const refusedArea = role === "organizer" ? PARTICIPANT_LIST : ORGANIZER_AREA;
  return isInside(pathname, refusedArea) ? homeOf(role) : path;
}

/** Acrescenta `voltar` a `/entrar` ou `/criar-conta`, mantendo as barras legíveis. */
export function withReturnPath(page: string, voltar: string | null): string {
  if (!voltar) return page;
  return `${page}?voltar=${encodeURIComponent(voltar).replaceAll("%2F", "/")}`;
}

export function loginPath(voltar: string): string {
  return withReturnPath(LOGIN_PATH, voltar);
}
