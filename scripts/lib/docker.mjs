// Só módulos nativos: os comandos funcionam em um clone limpo, antes de `npm install`.
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** Erro esperado: o comando mostra só a mensagem, sem pilha. */
export class CommandError extends Error {}

export function checkDocker() {
  const docker = spawnSync("docker", ["--version"], { stdio: "ignore" });
  if (docker.error) {
    throw new CommandError("Docker não encontrado. Instale o Docker e tente de novo.");
  }
  if (spawnSync("docker", ["compose", "version"], { stdio: "ignore" }).status !== 0) {
    throw new CommandError("Docker Compose não encontrado. Instale o Compose v2 e tente de novo.");
  }
  const daemon = spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], {
    encoding: "utf8",
  });
  if (daemon.status !== 0) {
    throw new CommandError(
      `O Docker não está respondendo. Inicie o Docker e tente de novo.\n${daemon.stderr.trim()}`,
    );
  }
}

/** Executa e devolve a saída, sem mostrar na tela. */
export function capture(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

/** Executa mostrando a saída na tela e devolve o código de saída. */
export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: "inherit", ...options });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

export function main(action) {
  action().catch((error) => {
    console.error(`\n${error instanceof CommandError ? error.message : error.stack}`);
    process.exitCode = 1;
  });
}
