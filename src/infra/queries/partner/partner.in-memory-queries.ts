import type { PartnerQueries } from "@/src/domain/partner/partner.queries";

export class PartnerInMemoryQueries implements PartnerQueries {
  constructor(private readonly keyHashes: ReadonlySet<string>) {}

  async hasKeyHash(keyHash: string): Promise<boolean> {
    return this.keyHashes.has(keyHash);
  }
}
