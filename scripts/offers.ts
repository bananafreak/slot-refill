// A real run against the clinic in .env.local (ticket 05): reads, plans and sends the offers.
// `pnpm offers` is the sweep; `pnpm offers <reservation id>` plays the webhook announcing that
// patient's cancellation. Preview first with `pnpm dry-run` (same arguments). Writes to Medevio:
// messages in request threads, the "nabídka odeslána" tag, done requests marked done again.
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import { offerLinkConfigFromEnv } from "../src/lib/offer-link.ts";
import { formatPragueDateTime } from "../src/lib/prague-time.ts";
import { dryRunTrigger } from "../src/lib/run/dry-run.ts";
import { runOffers } from "../src/lib/run/offer-run.ts";
import { runConfigFromEnv } from "../src/lib/run-config.ts";

try {
  const medevio = createMedevioClient(medevioConfigFromEnv());
  const config = runConfigFromEnv();
  const link = offerLinkConfigFromEnv();
  const trigger = dryRunTrigger(process.argv[2]);
  const { plan, results } = await runOffers(medevio, config, link, trigger);
  if (config.stopped)
    console.log("The stop switch is on (STOPPED): nothing sent.");
  const names = new Map(
    plan.freedSlots.flatMap(({ candidates }) =>
      candidates.map((c) => [c.requestId, c.patientName] as const),
    ),
  );
  for (const { slot, wave } of plan.freedSlots) {
    console.log(
      `Freed slot ${formatPragueDateTime(slot.start)} (${slot.source}): wave of ${wave.size}, ` +
        `offered before to ${wave.offeredBefore.length}, sending to ${wave.sending.length}`,
    );
  }
  if (plan.freedSlots.length === 0) console.log("No freed slot to offer.");
  if (results.length) {
    console.table(
      results.map(({ step, outcome, error }) => ({
        step: step.kind,
        patient: names.get(step.requestId) ?? step.requestId,
        outcome,
        error: error ?? "",
      })),
    );
  }
  if (results.some((r) => r.outcome === "failed" || r.outcome === "skipped")) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
