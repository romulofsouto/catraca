import { getDependencies } from "@/src/main";
import { toErrorResponse } from "./partner-responses";

type Handler<Context> = (request: Request, context: Context) => Promise<Response>;

/**
 * Toda rota de parceiros passa por aqui: a chave é conferida antes de a rota
 * olhar o corpo ou o ID, e cada erro vira a resposta do contrato.
 */
export function partnerRoute<Context>(route: string, handle: Handler<Context>): Handler<Context> {
  return async (request, context) => {
    try {
      const key = request.headers.get("x-api-key");
      await getDependencies().authenticatePartner.execute({ key });
      return await handle(request, context);
    } catch (error) {
      return toErrorResponse(error, route);
    }
  };
}
