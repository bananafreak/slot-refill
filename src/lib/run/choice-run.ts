import {
  type Choice,
  type ChoiceOutcome,
  planChoice,
} from "../planner/choice.ts";
import type { OfferLinkFacts } from "../planner/offer-state.ts";
import type { RunConfig, Snapshot, Step } from "../planner/snapshot.ts";
import type { StepResult } from "./execute.ts";

// A patient's click: read the clinic, plan the choice, carry it out. A move that fails is planned
// once more from a fresh read: the clinic may have changed since (the slot taken by a faster
// accept, 400 CALENDAR_CAPACITY_EXCEEDED: the loser of a race ends in the queue; the appointment
// already moved, 409 RESERVATION_ALREADY_CANCELED: "Hotovo"), or the move went through and its
// answer got lost, so the fresh read finds it settled and completes the tags. One retry, then it
// stops.

export type ChoiceIO = {
  /** The clinic with the link's request in it; null when this clinic has no such request. */
  read: () => Promise<Snapshot | null>;
  execute: (steps: Step[]) => Promise<StepResult[]>;
};

export type ChoiceRun = {
  outcome: ChoiceOutcome | "failed" | "unknown";
  /** Set after a move: the run for the slot it freed starts right away (ADR-003). */
  freedReservationId?: string;
  results: StepResult[];
};

export async function runChoice(
  io: ChoiceIO,
  link: OfferLinkFacts,
  choice: Choice,
  config: RunConfig,
): Promise<ChoiceRun> {
  const results: StepResult[] = [];
  let moved: string | undefined;
  let moveFailed = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const snapshot = await io.read();
    if (!snapshot) {
      if (attempt === 0) return { outcome: "unknown", results };
      break;
    }
    const plan = planChoice(snapshot, link, choice, config);
    // A move that went through on an earlier attempt, its answer lost: this read finds it settled.
    if (moveFailed && plan.outcome === "settled")
      moved = plan.freedReservationId;
    const carried = await io.execute(plan.steps);
    results.push(...carried);
    const moveResult = carried.find((r) => r.step.kind === "move");
    if (moveResult?.outcome === "done") moved = plan.freedReservationId;
    if (moveResult?.outcome === "failed") moveFailed = true;
    const failed = carried.some((result) => result.outcome === "failed");
    if (!failed) {
      return moved
        ? { outcome: "moved", freedReservationId: moved, results }
        : { outcome: plan.outcome, results };
    }
    // Only a move, or the tags after one, is worth a fresh read: the clinic may have changed
    // (the slot taken, the appointment moved) or the move went through without an answer.
    if (!moveFailed && !moved) break;
  }
  return moved
    ? { outcome: "moved", freedReservationId: moved, results }
    : { outcome: "failed", results };
}
