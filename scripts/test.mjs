import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { capture, checkDocker, CommandError, main, ROOT, run } from "./lib/docker.mjs";
import { loadWorktreeEnv } from "./lib/worktree.mjs";

const COMPOSE = ["compose", "--file", "compose.gates.yml"];
const { devDependencies } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

process.env.PLAYWRIGHT_VERSION = devDependencies["@playwright/test"];
process.env.HOST_USER = process.getuid ? `${process.getuid()}:${process.getgid()}` : "0:0";
// O aviso trata de uma versão futura do Vite e esconderia o resultado dos testes.
process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = "true";

const running = new Set();
let interrupted = false;

/** Executa com um prefixo em cada linha, porque as suítes rodam ao mesmo tempo. */
function runTask(label, command, args, env = {}) {
  if (interrupted) return Promise.resolve(1);
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    running.add(child);
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on("line", (line) => console.log(`[${label}] ${line}`));
    }
    child.on("error", reject);
    child.on("close", (code) => {
      running.delete(child);
      resolve(code ?? 1);
    });
  });
}

const vitest = (label, project, env) =>
  runTask(label, process.execPath, ["node_modules/vitest/vitest.mjs", "run", "--project", project], env);

async function runIntegration() {
  const started = await runTask("banco", "docker", [...COMPOSE, "up", "--detach", "--wait", "db"]);
  if (started !== 0) return started;
  const address = capture("docker", [...COMPOSE, "port", "db", "5432"]).stdout.trim();
  return vitest("integração", "integration", {
    TEST_DATABASE_URL: `postgresql://catraca:catraca@${address}/postgres`,
  });
}

async function runBrowser(databaseReady) {
  const built = await runTask("imagem", "docker", [...COMPOSE, "build", "app"]);
  if (built !== 0) return built;
  await databaseReady;
  const started = await runTask("aplicação", "docker", [...COMPOSE, "up", "--detach", "--wait", "app"]);
  if (started !== 0) {
    await runTask("aplicação", "docker", [...COMPOSE, "logs", "--no-color", "app"]);
    return started;
  }
  return runTask("navegador", "docker", [...COMPOSE, "run", "--rm", "--no-deps", "-T", "e2e"]);
}

/** Em um grupo de processos próprio, para um segundo Ctrl+C não interromper a limpeza. */
function removeStack() {
  return run(
    "docker",
    [...COMPOSE, "--profile", "e2e", "down", "--volumes", "--remove-orphans", "--rmi", "local"],
    { detached: true, stdio: "ignore" },
  );
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    interrupted = true;
    for (const child of running) child.kill("SIGTERM");
  });
}

main(async () => {
  await loadWorktreeEnv();
  // Com o mesmo nome de projeto do produto, a limpeza apagaria os contêineres e os dados dele.
  if (process.env.COMPOSE_PROJECT_NAME) process.env.COMPOSE_PROJECT_NAME += "-gates";

  if (!existsSync(join(ROOT, "node_modules/vitest"))) {
    throw new CommandError("Pacotes não instalados. Rode: npm ci");
  }
  checkDocker();
  await removeStack(); // sobras de uma execução encerrada à força

  let results;
  try {
    const integration = runIntegration();
    results = await Promise.all([
      vitest("unidade", "unit"),
      integration,
      runBrowser(integration),
    ]);
  } finally {
    if ((await removeStack()) !== 0) {
      console.error("Não foi possível remover os contêineres de teste (projeto catraca-gates).");
    }
  }

  if (interrupted) throw new CommandError("Testes interrompidos. Contêineres de teste removidos.");
  const names = ["unidade", "integração", "navegador"];
  console.log("\nResultado dos testes");
  names.forEach((name, index) => {
    console.log(`  ${name}: ${results[index] === 0 ? "passou" : "falhou"}`);
  });
  if (results.some((code) => code !== 0)) throw new CommandError("Há testes com falha.");
});
