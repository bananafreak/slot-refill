// What a run would offer now, against the clinic in .env.local, sending nothing (ticket 04).
// `pnpm dry-run` is the sweep; `pnpm dry-run <reservation id>` plays the webhook announcing that
// patient's cancellation. Reads only.
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import { dryRun, dryRunTrigger } from "../src/lib/run/dry-run.ts";
import { runConfigFromEnv } from "../src/lib/run-config.ts";

try {
  const medevio = createMedevioClient(medevioConfigFromEnv());
  const trigger = dryRunTrigger(process.argv[2]);
  const result = await dryRun(medevio, runConfigFromEnv(), trigger);
  console.log(
    trigger.kind === "sweep"
      ? "Sweep: only slots our moves freed (and, from ticket 05, slots already offered)."
      : `Announced cancellation: reservation ${trigger.reservationId}.`,
  );
  for (const slot of result.freedSlots) {
    console.log(`\nFreed slot ${slot.startPrague} (${slot.source})`);
    console.table(
      slot.candidates.map(
        ({ rank, patient, queue, interestAt, appointment }) => ({
          rank,
          patient,
          queue: queue ? `since ${interestAt}` : "",
          appointment: appointment ?? "none",
        }),
      ),
    );
    if (slot.skipped.length)
      console.table(
        slot.skipped.map(({ patient, reason }) => ({ patient, reason })),
      );
  }
  if (result.freedSlots.length === 0) console.log("\nNo freed slot to offer.");
  if (result.notFreed.length) {
    console.log("\nCancelled times the run leaves:");
    console.table(
      result.notFreed.map(({ startPrague, reason, reservationIds }) => ({
        start: startPrague,
        reason,
        reservations: reservationIds.join(", "),
      })),
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
