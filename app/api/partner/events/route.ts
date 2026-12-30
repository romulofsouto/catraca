import { toOffsetDateTime } from "@/app/_lib/date-time";
import { partnerRoute } from "@/app/_lib/partner-access";
import { partnerJson } from "@/app/_lib/partner-responses";
import { getDependencies } from "@/src/main";

export const dynamic = "force-dynamic";

export const GET = partnerRoute("GET /api/partner/events", async () => {
  const events = await getDependencies().listEventsOnSale.execute();
  return partnerJson(
    events.map(({ id, name, startsAt, priceCents, availableSeats }) => ({
      id,
      name,
      startsAt: toOffsetDateTime(startsAt),
      priceCents,
      availableSeats,
    })),
  );
});
