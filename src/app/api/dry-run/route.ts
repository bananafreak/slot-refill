import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { dryRun, dryRunTrigger } from "@/lib/run/dry-run";
import { runConfigFromEnv } from "@/lib/run-config";

// The dry run (ticket 04): what a run would offer now, as JSON, sending nothing. Behind the clinic
// link like the overview. `?reservation=<id>` plays the webhook announcing that patient's
// cancellation; without it, the sweep.
export async function GET(request: NextRequest) {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) {
    return Response.json({ error: "Private" }, { status: 404, headers });
  }
  let trigger: ReturnType<typeof dryRunTrigger>;
  try {
    trigger = dryRunTrigger(request.nextUrl.searchParams.get("reservation"));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Bad request" },
      { status: 400, headers },
    );
  }
  try {
    const medevio = createMedevioClient(medevioConfigFromEnv());
    const result = await dryRun(medevio, runConfigFromEnv(), trigger);
    return Response.json(result, { headers });
  } catch (error) {
    // Config errors and MedevioError carry no key (the client redacts it); log the message only.
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("Dry run failed:", message);
    return Response.json({ error: "Dry run failed" }, { status: 502, headers });
  }
}
