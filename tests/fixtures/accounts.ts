import { randomUUID } from "node:crypto";

export const SEED_PASSWORD = "catraca123";

export const ORGANIZER_A = { name: "Carla Lima", email: "organizador.a@catraca.test" };
export const ORGANIZER_B = { name: "Diego Rocha", email: "organizador.b@catraca.test" };
export const PARTICIPANT = { name: "Ana Souza", email: "participante@catraca.test" };

/** E-mail que nunca foi cadastrado. */
export function newEmail(): string {
  return `pessoa-${randomUUID()}@exemplo.com`;
}
