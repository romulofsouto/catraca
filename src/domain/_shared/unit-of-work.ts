export interface UnitOfWork {
  /** Executa o bloco de forma atômica: se ele lançar um erro, nada fica gravado. */
  run<T>(work: () => Promise<T>): Promise<T>;
}
