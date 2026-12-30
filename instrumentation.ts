/** Chamado uma vez quando o servidor inicia, e nunca durante `next build`. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startPaymentAnswers } = await import("@/src/main");
    startPaymentAnswers();
  }
}
