import { type Candidates, findCandidates } from "./candidates.ts";
import {
  type FreedSlot,
  findFreedSlots,
  type NotFreed,
} from "./freed-slots.ts";
import type { RunConfig, Snapshot, Trigger } from "./snapshot.ts";

// The planner's first part (ticket 04): which freed slots a run takes and who may be offered
// each, best first. Offers and waves build on this (ticket 05).

export type PlannedSlot = { slot: FreedSlot } & Candidates;

export type RunPlan = { freedSlots: PlannedSlot[]; notFreed: NotFreed[] };

export function planRun(
  snapshot: Snapshot,
  trigger: Trigger,
  config: RunConfig,
): RunPlan {
  const { freed, notFreed } = findFreedSlots(snapshot, trigger, config);
  return {
    freedSlots: freed.map((slot) => ({
      slot,
      ...findCandidates(slot, snapshot),
    })),
    notFreed,
  };
}
