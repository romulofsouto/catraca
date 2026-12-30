import { SessionToken } from "@/src/domain/session/session-token.vo";
import type { SessionQueries } from "@/src/domain/session/session.queries";
import type { CurrentAccount, GetCurrentAccountInput } from "./get-current-account.dto";

export class GetCurrentAccountUseCase {
  constructor(private readonly sessions: SessionQueries) {}

  async execute(input: GetCurrentAccountInput): Promise<CurrentAccount | null> {
    const token = SessionToken.parse(input.sessionToken);
    return token ? this.sessions.findCurrentAccount(token.hash, new Date()) : null;
  }
}
