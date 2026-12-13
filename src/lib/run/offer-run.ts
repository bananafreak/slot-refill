import "server-only";
import {
  createMedevioClient,
  type MedevioClient,
  medevioConfigFromEnv,
} from "../medevio/client.ts";
import { type OfferLinkConfig, offerLinkConfigFromEnv } from "../offer-link.ts";
import { planRun, type RunPlan } from "../planner/run.ts";
import type { RunConfig, Trigger } from "../planner/snapshot.ts";
import { runConfigFromEnv } from "../run-config.ts";
import { executeSteps, type StepResult } from "./execute.ts";
import { readSnapshot } from "./read-snapshot.ts";

// One run: read the clinic, plan, carry out the steps. The webhook, the schedule and the
// "Zkontrolovat teď" button (ticket 08) call it through `runFromEnv`; `pnpm offers` directly.

export type OfferRun = { plan: RunPlan; results: StepResult[] };

export async function runOffers(
  medevio: MedevioClient,
  config: RunConfig,
  link: OfferLinkConfig,
  trigger: Trigger,
  now: Date = new Date(),
): Promise<OfferRun> {
  const snapshot = await readSnapshot(medevio, config, now);
  const plan = planRun(snapshot, trigger, config);
  const results = await executeSteps(medevio, plan.steps, link, now);
  return { plan, results };
}

export type RunSummary = { freedSlots: number; sent: number; failed: number };

/** What a run did, for a notice or a log line: counts only. An undelivered offer counts as sent. */
export function runSummary({ plan, results }: OfferRun): RunSummary {
  return {
    freedSlots: plan.freedSlots.length,
    sent: results.filter(
      (r) =>
        r.step.kind === "send-offer" &&
        (r.outcome === "done" || r.outcome === "undelivered"),
    ).length,
    failed: results.filter((r) => r.outcome === "failed").length,
  };
}

/**
 * A run with the deployment's configuration, logged under `label`: what the webhook, the schedule
 * and "Zkontrolovat teď" call. Throws when the run cannot start or read the clinic.
 */
export async function runFromEnv(
  trigger: Trigger,
  label: string,
): Promise<RunSummary> {
  const run = await runOffers(
    createMedevioClient(medevioConfigFromEnv()),
    runConfigFromEnv(),
    offerLinkConfigFromEnv(),
    trigger,
  );
  for (const result of run.results) {
    if (result.outcome !== "failed") continue;
    // Medevio's code and message; they carry no key (the client redacts it).
    console.error(`${label}: ${result.step.kind} failed:`, result.error);
  }
  const summary = runSummary(run);
  console.log(
    `${label}: freed slots ${summary.freedSlots}, offers sent ${summary.sent}, failed steps ${summary.failed}.`,
  );
  return summary;
}
