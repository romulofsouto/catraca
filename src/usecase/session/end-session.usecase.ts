import { SessionToken } from "@/src/domain/session/session-token.vo";
import type { SessionRepository } from "@/src/domain/session/session.repository";
import type { EndSessionInput } from "./end-session.dto";

export class EndSessionUseCase {
  constructor(private readonly sessions: SessionRepository) {}

  async execute(input: EndSessionInput): Promise<void> {
    const token = SessionToken.parse(input.sessionToken);
    if (token) await this.sessions.deleteByTokenHash(token.hash);
  }
}
