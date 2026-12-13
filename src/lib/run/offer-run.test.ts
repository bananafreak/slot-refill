import { describe, expect, it } from "vitest";
import type { Step } from "../planner/snapshot.ts";
import type { StepResult } from "./execute.ts";
import { type OfferRun, runSummary } from "./offer-run.ts";

const offer = (requestId: string): Step => ({
  kind: "send-offer",
  requestId,
  clientMessageId: `offer:${requestId}`,
  slotStart: "2026-12-15T09:00:00.000Z",
  appointmentStart: null,
});
const tag = (requestId: string): Step => ({
  kind: "add-tag",
  requestId,
  tagId: "offer-sent",
});

const run = (freedSlots: number, results: StepResult[]): OfferRun => ({
  plan: {
    freedSlots: Array.from({
      length: freedSlots,
    }) as OfferRun["plan"]["freedSlots"],
    notFreed: [],
    steps: results.map((result) => result.step),
  },
  results,
});

describe("runSummary", () => {
  it("counts an offer Medevio stored but could not deliver as sent, and every failed step", () => {
    expect(
      runSummary(
        run(2, [
          { step: offer("a"), outcome: "done" },
          { step: tag("a"), outcome: "done" },
          { step: offer("b"), outcome: "undelivered" },
          { step: offer("c"), outcome: "failed", error: "500 INTERNAL" },
          { step: tag("c"), outcome: "skipped" },
          { step: tag("d"), outcome: "failed", error: "404 NOT_FOUND" },
        ]),
      ),
    ).toEqual({ freedSlots: 2, sent: 2, failed: 2 });
  });
});
