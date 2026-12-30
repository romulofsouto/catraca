import { Id } from "@/src/domain/_shared/id.vo";

export class SessionId extends Id {
  declare private readonly kind: "SessionId";

  static generate(): SessionId {
    return new SessionId(Id.newValue());
  }

  static from(raw: string): SessionId {
    return new SessionId(Id.parse(raw));
  }
}
