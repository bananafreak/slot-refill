import { type Candidates, findCandidates } from "./candidates.ts";
import {
  type FreedSlot,
  findFreedSlots,
  type NotFreed,
  takeForRun,
} from "./freed-slots.ts";
import type { RunConfig, Snapshot, Step, Trigger } from "./snapshot.ts";
import { planWaves, type Wave } from "./waves.ts";

// The planner: which freed slots a run takes and who may be offered each, best first (ticket 04),
// and the offers it sends in waves (ticket 05), as steps for the adapter.

export type PlannedSlot = { slot: FreedSlot; wave: Wave } & Candidates;

export type RunPlan = {
  freedSlots: PlannedSlot[];
  notFreed: NotFreed[];
  steps: Step[];
};

export function planRun(
  snapshot: Snapshot,
  trigger: Trigger,
  config: RunConfig,
): RunPlan {
  const { freed, notFreed } = takeForRun(
    findFreedSlots(snapshot, trigger, config),
  );
  const slots = freed.map((slot) => ({
    slot,
    ...findCandidates(slot, snapshot),
  }));
  const { slots: freedSlots, steps } = planWaves(slots, snapshot, config, {
    nextWaveNow: trigger.kind === "sweep" && trigger.nextWaveNow === true,
  });
  return { freedSlots, notFreed, steps };
}
