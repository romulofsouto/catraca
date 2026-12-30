import { eq } from "drizzle-orm";
import type { PartnerQueries } from "@/src/domain/partner/partner.queries";
import type { Database } from "@/src/infra/persistence/database";
import { partnerKeys } from "@/src/infra/persistence/schema/partner-keys";

export class PartnerDrizzleQueries implements PartnerQueries {
  constructor(private readonly db: Database) {}

  async hasKeyHash(keyHash: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: partnerKeys.id })
      .from(partnerKeys)
      .where(eq(partnerKeys.keyHash, keyHash));
    return rows.length > 0;
  }
}
