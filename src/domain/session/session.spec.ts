import { describe, expect, it } from "vitest";
import { AccountId } from "@/src/domain/account/account-id.vo";
import { Session } from "./session.entity";
import { SessionToken } from "./session-token.vo";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

describe("Session", () => {
  it("sessao dura 7 dias a partir da criacao", () => {
    const now = new Date("2026-12-30T12:00:00Z");
    const { session } = Session.create(AccountId.generate().value, now);

    expect(session.expiresAt.getTime() - now.getTime()).toBe(WEEK_MS);
    expect(session.isExpired(new Date(now.getTime() + WEEK_MS - 1))).toBe(false);
    expect(session.isExpired(new Date(now.getTime() + WEEK_MS))).toBe(true);
  });

  it("sessao guarda somente o hash do token", () => {
    const { session, token } = Session.create(AccountId.generate().value);

    expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(session.tokenHash).toBe(token.hash);
    expect(session.tokenHash).not.toContain(token.value);
  });
});

describe("SessionToken", () => {
  it("token gerado e unico e pode ser lido de volta", () => {
    const token = SessionToken.generate();
    expect(SessionToken.generate().equals(token)).toBe(false);
    expect(SessionToken.parse(token.value)?.hash).toBe(token.hash);
  });

  it.each(["", "abc", "a".repeat(44), `${"a".repeat(42)}!`])("token recusa %j", (raw) => {
    expect(SessionToken.parse(raw)).toBeNull();
  });
});
