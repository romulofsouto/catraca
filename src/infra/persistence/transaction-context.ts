import { AsyncLocalStorage } from "node:async_hooks";
import type { Database } from "./database";

const storage = new AsyncLocalStorage<Database>();

export function withTransaction<T>(transaction: Database, work: () => Promise<T>): Promise<T> {
  return storage.run(transaction, work);
}

/** Transação aberta por `UnitOfWork.run` ou, fora dela, a conexão comum. */
export function currentDatabase(fallback: Database): Database {
  return storage.getStore() ?? fallback;
}
