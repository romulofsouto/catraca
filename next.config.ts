import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Em desenvolvimento, o Next.js escreve no log os argumentos das actions, com o número do cartão.
  logging: { serverFunctions: false },
  experimental: {
    // Necessário para forbidden() responder 403. Por ser experimental, a versão do Next.js fica fixa.
    authInterrupts: true,
  },
};

export default nextConfig;
