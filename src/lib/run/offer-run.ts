import "server-only";
import type { MedevioClient } from "../medevio/client.ts";
import type { OfferLinkConfig } from "../offer-link.ts";
import { planRun, type RunPlan } from "../planner/run.ts";
import type { RunConfig, Trigger } from "../planner/snapshot.ts";
import { executeSteps, type StepResult } from "./execute.ts";
import { readSnapshot } from "./read-snapshot.ts";

// One run: read the clinic, plan, carry out the steps. The webhook, the schedule and the
// "Zkontrolovat teď" button (ticket 08) call this; so does `pnpm offers`.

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
