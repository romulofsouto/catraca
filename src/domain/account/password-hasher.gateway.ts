export interface PasswordHasher {
  hash(password: string): Promise<string>;
  /**
   * Com `hash` nulo, faz o mesmo trabalho e devolve `false`. Assim o tempo de
   * resposta não revela se o e-mail está cadastrado.
   */
  verify(password: string, hash: string | null): Promise<boolean>;
}
