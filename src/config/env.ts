import { z } from "zod";

const delay = z.coerce.number().int().min(0);

const schema = z.object({
  databaseUrl: z.url({ protocol: /^postgres(ql)?$/ }),
  partnerApiKey: z.string().min(1).default("catraca-parceiro-local"),
  // Demora das respostas do gateway simulado. Só os testes a encurtam.
  gatewayFastDelayMs: delay.default(3_000),
  gatewaySlowDelayMs: delay.default(33_000),
});

export type Env = Readonly<z.infer<typeof schema>>;

let cached: Env | undefined;

/** Validado no primeiro uso, para que `next build` não precise de banco nem de variáveis. */
export function getEnv(): Env {
  if (cached) return cached;

  const parsed = schema.safeParse({
    databaseUrl: process.env.DATABASE_URL,
    partnerApiKey: process.env.PARTNER_API_KEY || undefined,
    gatewayFastDelayMs: process.env.GATEWAY_FAST_DELAY_MS || undefined,
    gatewaySlowDelayMs: process.env.GATEWAY_SLOW_DELAY_MS || undefined,
  });
  if (!parsed.success) {
    const names = {
      databaseUrl: "DATABASE_URL",
      partnerApiKey: "PARTNER_API_KEY",
      gatewayFastDelayMs: "GATEWAY_FAST_DELAY_MS",
      gatewaySlowDelayMs: "GATEWAY_SLOW_DELAY_MS",
    };
    const invalid = parsed.error.issues.map(
      (issue) => names[issue.path[0] as keyof typeof names],
    );
    throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${invalid.join(", ")}`);
  }

  cached = Object.freeze(parsed.data);
  return cached;
}
