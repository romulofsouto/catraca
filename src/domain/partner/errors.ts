import { UnauthenticatedError } from "@/src/domain/_shared/errors";

/** Chave ausente, vazia ou desconhecida: quem recebe não distingue os casos. */
export class InvalidPartnerKeyError extends UnauthenticatedError {
  readonly code = "INVALID_PARTNER_KEY";

  constructor() {
    super("Invalid partner key");
  }
}
