import { capture, checkDocker, CommandError, main, run } from "./lib/docker.mjs";

main(async () => {
  checkDocker();
  const app = capture("docker", ["compose", "ps", "--format", "{{.State}}", "app"]);
  if (app.stdout.trim() !== "running") {
    throw new CommandError("O produto não está no ar. Suba com: npm run up");
  }
  if ((await run("docker", ["compose", "exec", "-T", "app", "node", "dist/seed.js"])) !== 0) {
    throw new CommandError("A seed falhou. Veja a causa acima.");
  }
});
