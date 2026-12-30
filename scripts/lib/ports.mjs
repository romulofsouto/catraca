import { connect, createServer } from "node:net";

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

export async function isPortInUse(port) {
  return (
    (await answers(port, "127.0.0.1")) || (await answers(port, "::1")) || !(await canListen(port))
  );
}
