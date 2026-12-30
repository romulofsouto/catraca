import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";

/** Para testes: executa o bloco direto, sem desfazer nada em caso de erro. */
export class InMemoryUnitOfWork implements UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}
