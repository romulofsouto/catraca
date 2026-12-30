// Dá a cada worktree um projeto do Compose e uma porta próprios, para que duas
// cópias do produto rodem ao mesmo tempo. O clone principal não é afetado.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { parseEnv } from "node:util";
import { capture, CommandError, ROOT } from "./docker.mjs";
import { isPortInUse } from "./ports.mjs";

const FIRST_PORT = 3100;
const PORT_COUNT = 900;

/** Em uma worktree, `.git` é um arquivo que aponta para a pasta `worktrees/` do clone principal. */
function isWorktree() {
  const git = join(ROOT, ".git");
  return (
    existsSync(git) &&
    statSync(git).isFile() &&
    /[\\/]worktrees[\\/][^\\/]+\s*$/.test(readFileSync(git, "utf8"))
  );
}

function readEnvFile(folder) {
  const file = join(folder, ".env");
  return existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
}

/** Inclui as worktrees paradas, cujas portas parecem livres. */
function portsOfOtherWorktrees() {
  const list = capture("git", ["worktree", "list", "--porcelain"]);
  if (list.status !== 0) {
    throw new CommandError(`Não foi possível listar as worktrees.\n${list.stderr.trim()}`);
  }
  const folders = [...list.stdout.matchAll(/^worktree (.+)$/gm)].map((match) => match[1]);
  return new Set(folders.map((folder) => Number(readEnvFile(folder).CATRACA_PORT)));
}

async function choosePort(hash) {
  const taken = portsOfOtherWorktrees();
  // O início varia com a pasta, para que worktrees criadas ao mesmo tempo não escolham a mesma.
  const start = parseInt(hash.slice(0, 8), 16) % PORT_COUNT;
  for (let step = 0; step < PORT_COUNT; step++) {
    const port = FIRST_PORT + ((start + step) % PORT_COUNT);
    if (!taken.has(port) && !(await isPortInUse(port))) return port;
  }
  throw new CommandError("Nenhuma porta livre para esta worktree. Defina CATRACA_PORT no .env.");
}

/**
 * Cria no `.env` da worktree o que faltar e carrega o arquivo. O Compose também
 * o lê. Variáveis já definidas no ambiente têm preferência.
 */
export async function loadWorktreeEnv() {
  if (!isWorktree()) return;

  const file = join(ROOT, ".env");
  const current = readEnvFile(ROOT);
  const hash = createHash("sha256").update(ROOT).digest("hex");
  const missing = [];
  if (!current.COMPOSE_PROJECT_NAME) {
    const folder = basename(ROOT).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    // O trecho final separa worktrees com o mesmo nome em pastas diferentes.
    missing.push(`COMPOSE_PROJECT_NAME=catraca-${folder}-${hash.slice(0, 6)}`);
  }
  if (!current.CATRACA_PORT) missing.push(`CATRACA_PORT=${await choosePort(hash)}`);

  if (missing.length > 0) {
    const header = "# Criado pelos scripts: projeto e porta desta worktree.";
    appendFileSync(file, `${existsSync(file) ? "\n" : ""}${[header, ...missing].join("\n")}\n`);
    console.log(`Worktree: ${missing.join(", ")} (gravado em .env)`);
  }
  process.loadEnvFile(file);
}
