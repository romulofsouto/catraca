import { DomainError } from "@/src/domain/_shared/errors";

/**
 * Confere vários campos sem parar no primeiro inválido. `collect` devolve o
 * valor criado ou guarda o erro de domínio em `errors`; outros erros seguem.
 */
export function errorCollector() {
  const errors: DomainError[] = [];
  const collect = <T>(create: () => T): T | undefined => {
    try {
      return create();
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      errors.push(error);
    }
  };
  return { errors, collect };
}
