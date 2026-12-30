import { connect, createServer } from "node:net";
import { capture, checkDocker, CommandError, main, run } from "./lib/docker.mjs";

const START_LIMIT_MS = 120_000;
const LOG_LINES = "30";

function readPort() {
  const raw = process.env.CATRACA_PORT || "3000";
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new CommandError(`CATRACA_PORT inválida: "${raw}". Use um número de 1 a 65535.`);
  }
  return port;
}

function answers(port, host) {
  return new Promise((resolve) => {
    const socket = connect({ port, host, timeout: 1_000 });
    const finish = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.on("connect", () => finish(true));
    socket.on("timeout", () => finish(false));
    socket.on("error", () => finish(false));
  });
}

function canListen(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", (error) => {
      if (error.code === "EADDRINUSE") resolve(false);
      // Portas abaixo de 1024 podem exigir permissão que o Docker tem e este processo não.
      else if (error.code === "EACCES") resolve(true);
      else reject(error);
    });
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

async function checkPort(port) {
  // Se o próprio produto já está nesta porta, subir de novo é permitido.
  const published = capture("docker", ["compose", "port", "app", "3000"]).stdout.trim();
  if (published.endsWith(`:${port}`)) return;

  const inUse =
    (await answers(port, "127.0.0.1")) || (await answers(port, "::1")) || !(await canListen(port));
  if (inUse) {
    throw new CommandError(
      `A porta ${port} já está em uso por outro programa. ` +
        "Libere a porta ou escolha outra, por exemplo: CATRACA_PORT=3100 npm run up",
    );
  }
}

function fail(cause) {
  const logs = capture("docker", ["compose", "logs", "--no-color", "--tail", LOG_LINES, "app", "db"]);
  throw new CommandError(
    `${cause}\n\nÚltimas linhas do log:\n${(logs.stdout + logs.stderr).trim()}`,
  );
}

async function isHealthy(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitUntilReady(port) {
  const deadline = Date.now() + START_LIMIT_MS;
  while (Date.now() < deadline) {
    if (await isHealthy(port)) return;

    const app = capture("docker", ["compose", "ps", "--all", "--format", "{{.State}}", "app"]);
    if (app.stdout.trim() === "exited") fail("A aplicação encerrou durante a subida.");
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  fail(`A aplicação não respondeu em ${START_LIMIT_MS / 1000} segundos.`);
}

main(async () => {
  const port = readPort();
  checkDocker();
  await checkPort(port);

  console.log("Preparando a imagem da aplicação. A primeira vez demora alguns minutos.");
  if ((await run("docker", ["compose", "build", "app"])) !== 0) {
    throw new CommandError("Não foi possível montar a imagem da aplicação. Veja a causa acima.");
  }
  if ((await run("docker", ["compose", "up", "--detach", "--remove-orphans"])) !== 0) {
    fail("Não foi possível iniciar os contêineres.");
  }
  await waitUntilReady(port);

  console.log(`\nCatraca no ar: http://localhost:${port}`);
  console.log("Para encerrar: npm run down");
});
