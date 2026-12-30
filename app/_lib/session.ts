import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { SESSION_DURATION_SECONDS } from "@/src/domain/session/session.entity";
import type { CurrentAccount } from "@/src/domain/session/session.queries";
import { getDependencies } from "@/src/main";
import { loginPath } from "./return-path";

const COOKIE_NAME = "catraca_session";

// Sem `secure`: o produto roda em http://localhost.
const COOKIE_OPTIONS = { httpOnly: true, sameSite: "lax", path: "/" } as const;

export async function readSessionToken(): Promise<string | null> {
  return (await cookies()).get(COOKIE_NAME)?.value ?? null;
}

/** Só pode ser chamada em server actions e route handlers. */
export async function writeSessionCookie(sessionToken: string): Promise<void> {
  (await cookies()).set(COOKIE_NAME, sessionToken, {
    ...COOKIE_OPTIONS,
    maxAge: SESSION_DURATION_SECONDS,
  });
}

/** Só pode ser chamada em server actions e route handlers. */
export async function removeSessionCookie(): Promise<void> {
  (await cookies()).delete({ name: COOKIE_NAME, ...COOKIE_OPTIONS });
}

/** Conta da sessão atual, ou `null` para visitante. Lida uma vez por requisição. */
export const getCurrentAccount = cache(async (): Promise<CurrentAccount | null> => {
  const sessionToken = await readSessionToken();
  return sessionToken ? getDependencies().getCurrentAccount.execute({ sessionToken }) : null;
});

/** Leva o visitante ao login e o traz de volta para `returnTo`. */
export async function requireAccount(returnTo: string): Promise<CurrentAccount> {
  return (await getCurrentAccount()) ?? redirect(loginPath(returnTo));
}

/**
 * Chame em toda página e em toda server action da área do organizador. Um
 * layout não basta: ele não roda de novo a cada navegação nem protege actions.
 */
export async function requireOrganizer(returnTo: string): Promise<CurrentAccount> {
  const account = await requireAccount(returnTo);
  if (account.role !== "organizer") forbidden();
  return account;
}

/** Chame em toda página e em toda server action que só participantes podem usar. */
export async function requireParticipant(returnTo: string): Promise<CurrentAccount> {
  const account = await requireAccount(returnTo);
  if (account.role !== "participant") forbidden();
  return account;
}
