import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    // Necessário para forbidden() responder 403. Por ser experimental, a versão do Next.js fica fixa.
    authInterrupts: true,
  },
};

export default nextConfig;
