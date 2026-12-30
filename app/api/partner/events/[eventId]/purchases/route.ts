import { partnerRoute } from "@/app/_lib/partner-access";
import { partnerJson, readPurchaseBody } from "@/app/_lib/partner-responses";
import { getDependencies } from "@/src/main";

export const dynamic = "force-dynamic";

export const POST = partnerRoute(
  "POST /api/partner/events/[eventId]/purchases",
  async (request, { params }: RouteContext<"/api/partner/events/[eventId]/purchases">) => {
    const { eventId } = await params;
    const { buyerEmail, cardNumber } = await readPurchaseBody(request);
    // O pagamento é respondido depois: 202 diz que a compra foi só registrada.
    const ticket = await getDependencies().purchaseTicket.execute({
      eventId,
      cardNumber,
      buyer: { channel: "partner", email: buyerEmail },
    });
    return partnerJson(ticket, 202);
  },
);
