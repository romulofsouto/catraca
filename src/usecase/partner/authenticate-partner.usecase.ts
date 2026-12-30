import { InvalidPartnerKeyError } from "@/src/domain/partner/errors";
import { PartnerKey } from "@/src/domain/partner/partner-key.vo";
import type { PartnerQueries } from "@/src/domain/partner/partner.queries";
import type { AuthenticatePartnerInput } from "./authenticate-partner.dto";

export class AuthenticatePartnerUseCase {
  constructor(private readonly partners: PartnerQueries) {}

  /** Termina sem erro só para uma chave cadastrada. */
  async execute(input: AuthenticatePartnerInput): Promise<void> {
    const key = PartnerKey.parse(input.key);
    if (!key || !(await this.partners.hasKeyHash(key.hash))) throw new InvalidPartnerKeyError();
  }
}
