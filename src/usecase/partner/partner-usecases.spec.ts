import { describe, expect, it } from "vitest";
import { InvalidPartnerKeyError } from "@/src/domain/partner/errors";
import { PartnerKey } from "@/src/domain/partner/partner-key.vo";
import { PartnerInMemoryQueries } from "@/src/infra/queries/partner/partner.in-memory-queries";
import { AuthenticatePartnerUseCase } from "./authenticate-partner.usecase";

const authenticate = new AuthenticatePartnerUseCase(
  new PartnerInMemoryQueries(new Set([PartnerKey.parse("chave-certa")!.hash])),
);

describe("autenticar parceiro", () => {
  it("aceita a chave cadastrada", async () => {
    await expect(authenticate.execute({ key: "chave-certa" })).resolves.toBeUndefined();
  });

  it("chave ausente, vazia e desconhecida dao o mesmo erro", async () => {
    for (const key of [null, "", "chave-errada", "chave-certa2"]) {
      await expect(authenticate.execute({ key })).rejects.toEqual(new InvalidPartnerKeyError());
    }
  });

  it("falha na consulta nao vira chave invalida", async () => {
    const failure = new Error("banco fora do ar");
    const broken = new AuthenticatePartnerUseCase({ hasKeyHash: () => Promise.reject(failure) });
    await expect(broken.execute({ key: "chave-certa" })).rejects.toBe(failure);
  });
});
