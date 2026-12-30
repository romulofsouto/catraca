import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CommandError, main, ROOT } from "./lib/docker.mjs";

const GATES = [
  { name: "lint", args: ["run", "lint"] },
  { name: "typecheck (tipos)", args: ["run", "typecheck"] },
  { name: "build", args: ["run", "build"] },
  { name: "test (testes)", args: ["test"] },
];

let current = null;
let interrupted = false;

// Repassa o sinal e espera o fim: `npm test` ainda precisa remover os contêineres.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    interrupted = true;
    if (signal !== "SIGINT") current?.kill(signal); // o Ctrl+C já chega a todo o grupo
  });
}

function npm(args) {
  return new Promise((resolve, reject) => {
    current = spawn("npm", args, { cwd: ROOT, stdio: "inherit" });
    current.on("error", reject);
    current.on("close", (code) => resolve(code ?? 1));
  });
}

main(async () => {
  if (!existsSync(join(ROOT, "node_modules/.package-lock.json"))) {
    console.log("Instalando os pacotes...");
    if ((await npm(["ci", "--no-audit", "--no-fund"])) !== 0) {
      throw new CommandError("Não foi possível instalar os pacotes. Veja a causa acima.");
    }
  }

  const passed = [];
  for (const gate of GATES) {
    if (interrupted) break;
    console.log(`\n=== Gate: ${gate.name}`);
    if ((await npm(gate.args)) !== 0) break;
    passed.push(gate);
  }

  const failed = GATES[passed.length];
  console.log("\nResumo dos gates");
  for (const gate of GATES) {
    const result = passed.includes(gate) ? "passou" : gate === failed ? (interrupted ? "interrompido" : "FALHOU") : "não executado";
    console.log(`  ${gate.name}: ${result}`);
  }
  if (interrupted) throw new CommandError("Gates interrompidos.");
  if (failed) throw new CommandError(`Gate com falha: ${failed.name}`);
  console.log("\nTodos os gates passaram.");
});
