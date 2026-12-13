import { describe, expect, it } from "vitest";
import { at } from "../planner/test-clinic.ts";
import { buildOverview } from "./overview.ts";
import { filterByPatient } from "./patient-filter.ts";
import { canceller, history, mover, offerAt } from "./test-history.ts";

// A patient calls the front desk (ticket 07): only the slots that involve them, their steps marked.

const SLOT = at("2026-12-17T10:00");
const OTHER = at("2026-12-18T09:00");

function clinic() {
  const eva = canceller("Eva Malá", SLOT, at("2026-12-14T08:00"));
  const karel = canceller("Karel Novák", OTHER, at("2026-12-14T08:10"));
  const petr = mover("Petr Šťastný", {
    from: at("2027-01-25T10:00"),
    to: SLOT,
    movedAt: at("2026-12-14T08:45"),
    messages: [
      offerAt(SLOT, at("2026-12-14T08:30")),
      offerAt(OTHER, at("2026-12-14T08:35")),
    ],
  });
  return buildOverview(
    history({
      cancelled: [eva.cancelled, karel.cancelled],
      requests: [eva.request, karel.request, petr.request],
      bookings: [petr.booking],
    }),
  ).slots;
}

describe("the patient search", () => {
  it("keeps only the slots that involve the patient and marks their steps", () => {
    const found = filterByPatient(clinic(), "eva");
    expect(found.map((f) => f.row.start)).toEqual([SLOT]);
    expect(
      found[0]?.row.steps
        .filter((_, i) => found[0]?.marked[i])
        .map((s) => s.kind),
    ).toEqual(["cancelled"]);
  });

  it("ignores case and diacritics", () => {
    const found = filterByPatient(clinic(), "stastny");
    expect(found.map((f) => f.row.start)).toEqual([OTHER, SLOT]);
    expect(found[1]?.marked).toEqual([false, true, true]);
  });

  it("shows every slot, nothing marked, for an empty search", () => {
    const found = filterByPatient(clinic(), "  ");
    expect(found).toHaveLength(2);
    expect(found.every((f) => f.marked.every((m) => !m))).toBe(true);
  });
});
