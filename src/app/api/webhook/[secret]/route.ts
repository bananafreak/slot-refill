import type { NextRequest } from "next/server";
import { tokenMatches } from "@/lib/access";
import { runFromEnv } from "@/lib/run/offer-run";
import { deliveryShape, readWebhook } from "@/lib/webhook";

// The Medevio webhook (ticket 08, ADR-003): a patient's own cancellation or change of time starts the
// run for the time it freed. The URL's last segment is RUN_SECRET. Delivery is at least once and the run is
// idempotent, so a failed step answers 500 for Medevio to deliver again. Every delivery's shape
// (keys and kinds, no values) and header names go to the log: Medevio documents neither.

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/webhook/[secret]">,
) {
  const { secret } = await ctx.params;
  if (!tokenMatches(secret, process.env.RUN_SECRET?.trim())) {
    return Response.json(
      { error: "Not found" },
      { status: 404, headers: HEADERS },
    );
  }
  const headerNames = [...request.headers.keys()].sort().join(", ");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    console.error("Webhook: body is not JSON; headers:", headerNames);
    return Response.json(
      { error: "Expected JSON" },
      { status: 400, headers: HEADERS },
    );
  }
  console.log(
    "Webhook delivery:",
    JSON.stringify(deliveryShape(body)),
    "headers:",
    headerNames,
  );
  const delivery = readWebhook(body);
  if (!delivery.run) {
    console.log(`Webhook: ignored (${delivery.reason}).`);
    return Response.json({ ignored: delivery.reason }, { headers: HEADERS });
  }
  try {
    const { freedSlots, sent, failed } = await runFromEnv(
      delivery.trigger,
      `Webhook (${delivery.changeType})`,
    );
    return Response.json(
      { freedSlots, sent, failed },
      { status: failed ? 500 : 200, headers: HEADERS },
    );
  } catch (error) {
    // Config errors and MedevioError carry no key (the client redacts it); log the message only.
    console.error(
      "Webhook run failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json(
      { error: "Run failed" },
      { status: 500, headers: HEADERS },
    );
  }
}
