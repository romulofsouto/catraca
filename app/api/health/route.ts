import { getDependencies } from "@/src/main";

export const dynamic = "force-dynamic";

export async function GET() {
  const ready = await getDependencies().isDatabaseReady();
  return ready
    ? Response.json({ status: "ok" })
    : Response.json({ status: "unavailable" }, { status: 503 });
}
