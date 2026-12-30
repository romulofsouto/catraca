import { Id } from "@/src/domain/_shared/id.vo";

export class AccountId extends Id {
  // Diferencia este tipo dos outros identificadores no compilador.
  declare private readonly kind: "AccountId";

  static generate(): AccountId {
    return new AccountId(Id.newValue());
  }

  static from(raw: string): AccountId {
    return new AccountId(Id.parse(raw));
  }
}
