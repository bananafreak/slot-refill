import { describe, expect, it } from "vitest";
import { movedFromNote } from "../planner/marks.ts";
import { offerText } from "../planner/offer-message.ts";
import type { OfferLinkFacts } from "../planner/offer-state.ts";
import type {
  Message,
  Reservation,
  Snapshot,
  Step,
} from "../planner/snapshot.ts";
import {
  at,
  CONFIG,
  cancelled,
  openSlot,
  request,
  snapshot,
  TAGS,
} from "../planner/test-clinic.ts";
import { runChoice } from "./choice-run.ts";
import type { StepResult } from "./execute.ts";

// A patient's click end to end, with Medevio's answers played back: the race two accepts of one
// slot run, where the loser's move is refused and the click ends in the queue.

const SLOT = at("2026-12-17T10:00");
const SENT = at("2026-12-14T08:30");
const JANA = at("2027-01-18T10:00");
const offer: Message = {
  createdAt: SENT,
  senderType: "STAFF",
  origin: "API",
  text: offerText({ slotStart: SLOT, appointmentStart: JANA, link: "x" }),
};
const jana = request("Jana", {
  id: "request-jana",
  appointments: [JANA],
  tags: [TAGS.offerSent],
  messages: [offer],
});
const link: OfferLinkFacts = {
  requestId: jana.id,
  appointmentStart: JANA,
  sentAt: new Date(SENT),
  expired: false,
};
const accept = { kind: "accept", slotStart: SLOT } as const;

/** Jana's view of the clinic: the slot still free, or already taken by Petr. */
const clinic = (free: boolean): Snapshot =>
  snapshot({
    cancelled: [cancelled(SLOT)],
    openSlots: free ? [openSlot(SLOT)] : [],
    requests: [jana],
  });

/** Plays Medevio: each read returns the next snapshot; a move fails with `moveFails` codes in turn. */
function medevio(reads: Snapshot[], moveFails: (string | null)[] = []) {
  const carried: Step[][] = [];
  return {
    carried,
    io: {
      read: async () => reads.shift() ?? null,
      execute: async (steps: Step[]): Promise<StepResult[]> => {
        carried.push(steps);
        let failed = false;
        return steps.map((step) => {
          if (failed) return { step, outcome: "skipped" };
          const code = step.kind === "move" ? moveFails.shift() : null;
          if (code) {
            failed = true;
            return { step, outcome: "failed", code, error: code };
          }
          return { step, outcome: "done" };
        });
      },
    },
  };
}

describe("a patient's choice, carried out", () => {
  it("moves when the slot is free", async () => {
    const { io, carried } = medevio([clinic(true)]);
    const run = await runChoice(io, link, accept, CONFIG);
    expect(run.outcome).toBe("moved");
    expect(run.freedReservationId).toBe(jana.reservations[0]?.id);
    expect(carried.map((steps) => steps.map((s) => s.kind))).toEqual([
      ["move", "remove-tag"],
    ]);
  });

  it("queues the loser of a race: the move refused, read again, planned again", async () => {
    const { io, carried } = medevio(
      [clinic(true), clinic(false)],
      ["CALENDAR_CAPACITY_EXCEEDED"],
    );
    const run = await runChoice(io, link, accept, CONFIG);
    expect(run.outcome).toBe("queued");
    expect(run.freedReservationId).toBeUndefined();
    expect(carried.map((steps) => steps.map((s) => s.kind))).toEqual([
      ["move", "remove-tag"],
      ["add-tag", "remove-tag", "send-message"],
    ]);
  });

  it("tries once more, then stops and says it failed", async () => {
    const { io, carried } = medevio(
      [clinic(true), clinic(true)],
      ["CALENDAR_BUSY", "CALENDAR_BUSY"],
    );
    const run = await runChoice(io, link, accept, CONFIG);
    expect(run.outcome).toBe("failed");
    expect(carried).toHaveLength(2);
  });

  it("does not move twice when a refused move is planned again and refused again", async () => {
    const { io, carried } = medevio(
      [clinic(true), clinic(true)],
      ["BAD_USER_INPUT", "BAD_USER_INPUT"],
    );
    const run = await runChoice(io, link, accept, CONFIG);
    expect(run.outcome).toBe("failed");
    expect(carried).toHaveLength(2);
  });

  it("counts a move that went through as moved and completes the tags on a fresh read", async () => {
    const old = jana.reservations[0] as Reservation;
    const afterMove = snapshot({
      cancelled: [cancelled(SLOT)],
      requests: [
        {
          ...jana,
          reservations: [
            { ...old, canceledAt: at("2026-12-14T09:00") },
            {
              ...old,
              id: "moved",
              start: SLOT,
              end: old.end,
              note: movedFromNote(JANA),
            },
          ],
        },
      ],
    });
    const { io, carried } = medevio([clinic(true), afterMove]);
    let calls = 0;
    const run = await runChoice(
      {
        ...io,
        execute: async (steps) => {
          const results = await io.execute(steps);
          // The first tag removal gets no answer.
          return calls++ === 0
            ? results.map((r) =>
                r.step.kind === "move"
                  ? r
                  : { ...r, outcome: "failed" as const, code: "HTTP_502" },
              )
            : results;
        },
      },
      link,
      accept,
      CONFIG,
    );
    expect(run.outcome).toBe("moved");
    expect(run.freedReservationId).toBe(old.id);
    expect(carried.map((steps) => steps.map((s) => s.kind))).toEqual([
      ["move", "remove-tag"],
      ["remove-tag"],
    ]);
  });

  it("reads again after a move that got no answer, and finds it went through", async () => {
    const old = jana.reservations[0] as Reservation;
    const afterMove = snapshot({
      cancelled: [cancelled(SLOT)],
      requests: [
        {
          ...jana,
          reservations: [
            { ...old, canceledAt: at("2026-12-14T09:00") },
            { ...old, id: "moved", start: SLOT, note: movedFromNote(JANA) },
          ],
        },
      ],
    });
    const { io, carried } = medevio([clinic(true), afterMove], ["HTTP_504"]);
    const run = await runChoice(io, link, accept, CONFIG);
    expect(run.outcome).toBe("moved");
    expect(run.freedReservationId).toBe(old.id);
    expect(carried.map((steps) => steps.map((s) => s.kind))).toEqual([
      ["move", "remove-tag"],
      ["remove-tag"],
    ]);
  });

  it("says the link is unknown when its request is not in the clinic", async () => {
    const { io } = medevio([]);
    expect((await runChoice(io, link, accept, CONFIG)).outcome).toBe("unknown");
  });
});
