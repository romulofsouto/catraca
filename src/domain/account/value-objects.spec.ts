import { describe, expect, it } from "vitest";
import { InvalidIdError } from "@/src/domain/_shared/errors";
import { AccountId } from "./account-id.vo";
import { AccountName } from "./account-name.vo";
import { AccountRole } from "./account-role.vo";
import { Email } from "./email.vo";
import {
  InvalidAccountNameError,
  InvalidAccountRoleError,
  InvalidEmailError,
  InvalidPasswordError,
} from "./errors";
import { PlainPassword } from "./plain-password.vo";

describe("Email", () => {
  it("email normaliza caixa e espacos", () => {
    expect(Email.create("  Ana@Exemplo.COM ").value).toBe("ana@exemplo.com");
  });

  it.each(["", "ana", "ana@", "@exemplo.com", "ana@exemplo", "ana souza@exemplo.com"])(
    "email recusa %j",
    (raw) => {
      expect(() => Email.create(raw)).toThrow(InvalidEmailError);
    },
  );

  it("email aceita 254 caracteres e recusa 255", () => {
    const withLength = (length: number) => {
      const domain = `${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(60)}.com`;
      return `${"a".repeat(length - domain.length - 1)}@${domain}`;
    };
    expect(Email.create(withLength(254)).value).toHaveLength(254);
    expect(() => Email.create(withLength(255))).toThrow(InvalidEmailError);
  });
});

describe("PlainPassword", () => {
  it("senha aceita 8 e 72 e recusa 7 e 73", () => {
    expect(PlainPassword.create("a".repeat(8)).value).toHaveLength(8);
    expect(PlainPassword.create("a".repeat(72)).value).toHaveLength(72);
    expect(() => PlainPassword.create("a".repeat(7))).toThrow(InvalidPasswordError);
    expect(() => PlainPassword.create("a".repeat(73))).toThrow(InvalidPasswordError);
  });

  it("senha conta pontos de codigo e preserva espacos", () => {
    expect(() => PlainPassword.create("🎫".repeat(7))).toThrow(InvalidPasswordError);
    expect(PlainPassword.create("🎫".repeat(72)).value).toBe("🎫".repeat(72));
    expect(PlainPassword.create("  senha  ").value).toBe("  senha  ");
  });

  it("senha nao pode ser serializada", () => {
    expect(() => JSON.stringify(PlainPassword.create("catraca123"))).toThrow();
  });
});

describe("AccountName", () => {
  it("nome aceita 1 e 100 e recusa vazio e 101", () => {
    expect(AccountName.create("A").value).toBe("A");
    expect(AccountName.create(` ${"a".repeat(100)} `).value).toHaveLength(100);
    expect(() => AccountName.create("   ")).toThrow(InvalidAccountNameError);
    expect(() => AccountName.create("a".repeat(101))).toThrow(InvalidAccountNameError);
  });

  it("nome recusa caracteres de controle", () => {
    expect(() => AccountName.create("Ana\u0000Souza")).toThrow(InvalidAccountNameError);
  });
});

describe("AccountRole e AccountId", () => {
  it("papel aceita somente os dois valores", () => {
    expect(AccountRole.create("organizer").value).toBe("organizer");
    expect(() => AccountRole.create("admin")).toThrow(InvalidAccountRoleError);
  });

  it("identificador recusa valor que nao e UUID v4", () => {
    const id = AccountId.generate();
    expect(AccountId.from(id.value).equals(id)).toBe(true);
    expect(() => AccountId.from("1")).toThrow(InvalidIdError);
  });
});
