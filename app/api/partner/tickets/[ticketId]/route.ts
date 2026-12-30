import { partnerRoute } from "@/app/_lib/partner-access";
import { partnerJson } from "@/app/_lib/partner-responses";
import { getDependencies } from "@/src/main";

export const dynamic = "force-dynamic";

export const GET = partnerRoute(
  "GET /api/partner/tickets/[ticketId]",
  async (_request, { params }: RouteContext<"/api/partner/tickets/[ticketId]">) => {
    const { ticketId } = await params;
    return partnerJson(await getDependencies().getTicket.execute({ ticketId }));
  },
);
