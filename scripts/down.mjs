import { checkDocker, CommandError, main, run } from "./lib/docker.mjs";

main(async () => {
  checkDocker();
  if ((await run("docker", ["compose", "down", "--remove-orphans"])) !== 0) {
    throw new CommandError("Não foi possível encerrar o produto. Veja a causa acima.");
  }
  console.log("\nCatraca encerrada. Os dados foram mantidos para a próxima subida.");
});
