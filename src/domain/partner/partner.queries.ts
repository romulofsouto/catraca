export interface PartnerQueries {
  hasKeyHash(keyHash: string): Promise<boolean>;
}
