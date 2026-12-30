import { AccountId } from "@/src/domain/account/account-id.vo";
import { Email } from "@/src/domain/account/email.vo";
import { InvalidTicketBuyerError } from "./errors";

export type SalesChannel = "showcase" | "partner";

/** Quem comprou: uma conta, na vitrine, ou um e-mail, por um parceiro. */
export class TicketBuyer {
  private constructor(private readonly identity: AccountId | Email) {}

  static showcase(accountId: AccountId): TicketBuyer {
    return new TicketBuyer(accountId);
  }

  static partner(email: Email): TicketBuyer {
    return new TicketBuyer(email);
  }

  static restore(props: { accountId: string | null; buyerEmail: string | null }): TicketBuyer {
    if (props.accountId !== null && props.buyerEmail === null) {
      return TicketBuyer.showcase(AccountId.from(props.accountId));
    }
    if (props.buyerEmail !== null && props.accountId === null) {
      return TicketBuyer.partner(Email.fromTrusted(props.buyerEmail));
    }
    throw new InvalidTicketBuyerError();
  }

  get channel(): SalesChannel {
    return this.identity instanceof AccountId ? "showcase" : "partner";
  }

  get accountId(): string | null {
    return this.identity instanceof AccountId ? this.identity.value : null;
  }

  get email(): string | null {
    return this.identity instanceof Email ? this.identity.value : null;
  }

  equals(other: TicketBuyer): boolean {
    return this.accountId === other.accountId && this.email === other.email;
  }
}
