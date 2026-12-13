import { handleSchedule } from "@vercel/schedules";
import { runFromEnv } from "@/lib/run/offer-run";

// The sweep (ticket 08, ADR-003): a Vercel Schedule every 15 minutes, Prague time (vercel.json).
// A private function target: only the scheduler invokes it, so it has no secret to check. It keeps
// going with slots already offered and slots our moves freed; it never starts an unknown
// cancellation. Function targets are not retried; the next sweep is the retry. A thrown error shows
// as a 500 in the schedule's execution history.

export const POST = handleSchedule(async ({ executionId, scheduledAt }) => {
  const label = `Sweep ${executionId} (${scheduledAt.toISOString()})`;
  let failed: number;
  try {
    ({ failed } = await runFromEnv({ kind: "sweep" }, label));
  } catch (error) {
    // Config errors and MedevioError carry no key (the client redacts it); pass the message only.
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(`${label} failed:`, message);
    throw new Error(`Sweep failed: ${message}`);
  }
  if (failed) throw new Error(`Sweep: ${failed} steps failed`);
});
