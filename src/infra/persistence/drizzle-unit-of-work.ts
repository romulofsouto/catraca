import type { UnitOfWork } from "@/src/domain/_shared/unit-of-work";
import type { Database } from "./database";
import { currentDatabase, withTransaction } from "./transaction-context";

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Database) {}

  /** Dentro de outra transação, abre um ponto de salvamento nela. */
  run<T>(work: () => Promise<T>): Promise<T> {
    return currentDatabase(this.db).transaction((transaction) =>
      withTransaction(transaction, work),
    );
  }
}
