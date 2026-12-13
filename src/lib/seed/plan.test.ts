import { describe, expect, it } from "vitest";
import {
  nextAppointment,
  planSeed,
  type SeedInput,
  type SeedStep,
  type Slot,
} from "./plan.ts";

const ELIGIBLE = "eligible-type";
const FOLLOW_UP = "follow-up-type";
const INTEREST = "interest-tag";
const CALENDAR = "calendar-1";

// Monday 14 Dec 2026, 10:00 in Prague.
const NOW = new Date("2026-12-14T09:00:00Z");

/** A cancelled appointment's time, 30 minutes long. */
const freedTime = (start: string) => ({
  start,
  end: new Date(new Date(start).getTime() + 30 * 60_000).toISOString(),
});

const slot = (start: string): Slot => ({
  start,
  end: new Date(new Date(start).getTime() + 30 * 60_000).toISOString(),
  calendarId: CALENDAR,
  windowId: "window-1",
});

/** Tuesdays and Thursdays at 10:00 and 11:00 Prague for eight weeks from 15 Dec 2026. */
const CALENDAR_SLOTS: Slot[] = Array.from({ length: 32 }, (_, index) => {
  const pair = Math.floor(index / 2);
  const day = Math.floor(pair / 2) * 7 + (pair % 2) * 2;
  return slot(
    new Date(Date.UTC(2026, 11, 15 + day, 9 + (index % 2))).toISOString(),
  );
});

/** A request of the type with these active appointments. */
const request = (typeId: string, ...appointmentStarts: string[]) => ({
  typeId,
  appointmentStarts,
});

const ALL_ROLES = [
  "later1",
  "later2",
  "later3",
  "later4",
  "later5",
  "later6",
  "later7",
  "later8",
  "later9",
  "later10",
  "later11",
  "soon1",
  "soon2",
  "soon3",
  "soon4",
  "soon5",
] as const;

/** Every patient but the one who cancels, with a request whose appointment is long past. */
const everyoneServed = Object.fromEntries(
  ALL_ROLES.map((role) => [role, [request(ELIGIBLE)]]),
);

const bookedAt = (plan: { steps: SeedStep[] }) =>
  plan.steps.map((step) => [
    step.role,
    step.kind === "book" && step.slot.start,
  ]);

function input(overrides: Partial<SeedInput> = {}): SeedInput {
  return {
    now: NOW,
    eligibleTypeId: ELIGIBLE,
    followUpTypeId: FOLLOW_UP,
    interestTagId: INTEREST,
    minLeadHours: 3,
    existing: {},
    eligibleSlots: CALENDAR_SLOTS,
    followUpSlots: CALENDAR_SLOTS,
    ...overrides,
  };
}

describe("planSeed", () => {
  it("books the appointment to cancel on the first eligible slot at least a day ahead", () => {
    const plan = planSeed(
      input({
        eligibleSlots: [
          slot("2026-12-14T13:00:00.000Z"),
          slot("2026-12-15T08:30:00.000Z"),
          ...CALENDAR_SLOTS,
        ],
      }),
    );
    expect(plan.freedStart).toBe("2026-12-15T09:00:00.000Z");
    expect(plan.steps).toContainEqual({
      role: "freed",
      kind: "book",
      typeId: ELIGIBLE,
      slot: slot("2026-12-15T09:00:00.000Z"),
    });
  });

  it("books six later appointments of the eligible type, a week apart after the freed slot", () => {
    const later = bookedAt(planSeed(input())).filter(([role]) =>
      ["later1", "later2", "later3", "later4", "later5", "later6"].includes(
        String(role),
      ),
    );
    expect(later).toEqual([
      ["later1", "2026-12-22T09:00:00.000Z"],
      ["later2", "2026-12-29T09:00:00.000Z"],
      ["later3", "2027-01-05T09:00:00.000Z"],
      ["later4", "2027-01-12T09:00:00.000Z"],
      ["later5", "2027-01-19T09:00:00.000Z"],
      ["later6", "2027-01-26T09:00:00.000Z"],
    ]);
  });

  it("books five more later candidates, on the Thursdays between the weekly ones", () => {
    const booked = Object.fromEntries(bookedAt(planSeed(input())));
    expect(
      ["later7", "later8", "later9", "later10", "later11"].map(
        (r) => booked[r],
      ),
    ).toEqual([
      "2026-12-24T09:00:00.000Z",
      "2026-12-31T09:00:00.000Z",
      "2027-01-07T09:00:00.000Z",
      "2027-01-14T09:00:00.000Z",
      "2027-01-21T09:00:00.000Z",
    ]);
  });

  it("books five appointments to cancel on the next slots after the freed one nobody else took", () => {
    const booked = Object.fromEntries(bookedAt(planSeed(input())));
    expect(
      ["soon1", "soon2", "soon3", "soon4", "soon5"].map((r) => booked[r]),
    ).toEqual([
      "2026-12-15T10:00:00.000Z",
      "2026-12-17T09:00:00.000Z",
      "2026-12-17T10:00:00.000Z",
      "2026-12-22T10:00:00.000Z",
      "2026-12-24T10:00:00.000Z",
    ]);
  });

  it("adds two eligible requests with the interest tag and no appointment", () => {
    const steps = planSeed(input()).steps;
    for (const role of ["tagged1", "tagged2"] as const) {
      expect(steps).toContainEqual({
        role,
        kind: "tag",
        typeId: ELIGIBLE,
        tagId: INTEREST,
      });
    }
  });

  it("books the follow-up, of a type that is not eligible, on its first slot after the freed slot", () => {
    const plan = planSeed(
      input({
        followUpSlots: [
          slot("2026-12-15T08:00:00.000Z"),
          slot("2026-12-15T12:00:00.000Z"),
        ],
      }),
    );
    expect(plan.steps).toContainEqual({
      role: "followUp",
      kind: "book",
      typeId: FOLLOW_UP,
      slot: slot("2026-12-15T12:00:00.000Z"),
    });
  });

  it("books the follow-up past a time another seeded patient took, in the shared calendar", () => {
    // Medevio refused the follow-up on soon1's time (overlapping reservation).
    const booked = Object.fromEntries(
      bookedAt(
        planSeed(
          input({
            followUpSlots: [
              slot("2026-12-15T10:00:00.000Z"),
              slot("2026-12-15T10:15:00.000Z"),
              slot("2026-12-15T11:00:00.000Z"),
            ],
          }),
        ),
      ),
    );
    expect(booked.soon1).toBe("2026-12-15T10:00:00.000Z");
    expect(booked.followUp).toBe("2026-12-15T11:00:00.000Z");
  });

  it("plans nothing when every patient has their request and the appointment to cancel is ahead", () => {
    const plan = planSeed(
      input({
        existing: {
          freed: [request(ELIGIBLE, "2026-12-17T09:00:00.000Z")],
          ...everyoneServed,
          later1: [request(ELIGIBLE, "2026-12-29T09:00:00.000Z")],
          later2: [request(ELIGIBLE, "2027-01-05T09:00:00.000Z")],
          later3: [request(ELIGIBLE, "2027-01-12T09:00:00.000Z")],
          later4: [request(ELIGIBLE, "2027-01-19T09:00:00.000Z")],
          later5: [request(ELIGIBLE, "2027-01-26T09:00:00.000Z")],
          later6: [request(ELIGIBLE, "2027-02-02T09:00:00.000Z")],
          tagged1: [request(ELIGIBLE)],
          tagged2: [request(ELIGIBLE)],
          followUp: [request(FOLLOW_UP, "2026-12-22T09:00:00.000Z")],
        },
      }),
    );
    expect(plan).toEqual({
      freedStart: "2026-12-17T09:00:00.000Z",
      steps: [],
    });
  });

  it("starts the next cycle with only a new appointment to cancel, leaving what patients did", () => {
    // The last cycle cancelled the appointment; later1 moved onto the next day, tagged1
    // accepted and has an appointment now, later2's appointment is long past.
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T09:00:00Z"),
        existing: {
          freed: [request(ELIGIBLE)],
          later1: [request(ELIGIBLE, "2026-12-16T13:00:00.000Z")],
          later2: [request(ELIGIBLE)],
          later3: [request(ELIGIBLE, "2027-01-12T09:00:00.000Z")],
          later4: [request(ELIGIBLE, "2027-01-19T09:00:00.000Z")],
          later5: [request(ELIGIBLE, "2027-01-26T09:00:00.000Z")],
          later6: [request(ELIGIBLE, "2027-02-02T09:00:00.000Z")],
          tagged1: [request(ELIGIBLE, "2026-12-16T13:30:00.000Z")],
          tagged2: [request(ELIGIBLE)],
          followUp: [request(FOLLOW_UP)],
          ...Object.fromEntries(
            ALL_ROLES.filter((r) => !r.match(/^later[1-6]$/)).map((r) => [
              r,
              [request(ELIGIBLE)],
            ]),
          ),
        },
      }),
    );
    expect(plan.freedStart).toBe("2026-12-17T09:00:00.000Z");
    expect(bookedAt(plan)).toEqual([["freed", "2026-12-17T09:00:00.000Z"]]);
  });

  it("books the next cycle's appointment past a slot the last cycle freed and still offers", () => {
    // 02's cycle 3: the first slot a day ahead was the one the last cycle freed.
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T09:00:00Z"),
        existing: { freed: [request(ELIGIBLE)] },
        freedInPlay: [freedTime("2026-12-17T09:00:00.000Z")],
        cycleOnly: true,
      }),
    );
    // The 9:00 slot is in play; the next free one starts after it ends.
    expect(plan.freedStart).toBe("2026-12-17T10:00:00.000Z");
  });

  it("skips a slot that overlaps a freed time still in play, not only one starting with it", () => {
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T09:00:00Z"),
        existing: { freed: [request(ELIGIBLE)] },
        eligibleSlots: [
          slot("2026-12-17T09:15:00.000Z"),
          slot("2026-12-17T09:30:00.000Z"),
        ],
        freedInPlay: [freedTime("2026-12-17T09:00:00.000Z")],
        cycleOnly: true,
      }),
    );
    expect(plan.freedStart).toBe("2026-12-17T09:30:00.000Z");
  });

  it("books the appointment to cancel beyond the lead time when that is longer than a day", () => {
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T09:00:00Z"),
        minLeadHours: 48,
        existing: { freed: [request(ELIGIBLE)] },
        eligibleSlots: [slot("2026-12-16T12:00:00.000Z"), ...CALENDAR_SLOTS],
      }),
    );
    expect(plan.freedStart).toBe("2026-12-17T09:00:00.000Z");
  });

  it("plans only the appointment to cancel for a demo cycle, whatever else the roster lacks", () => {
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T09:00:00Z"),
        existing: { freed: [request(ELIGIBLE)] },
        // No slot a week after the freed one: the later roles could not be booked.
        eligibleSlots: [slot("2026-12-17T09:00:00.000Z")],
        followUpSlots: [],
        cycleOnly: true,
      }),
    );
    expect(bookedAt(plan)).toEqual([["freed", "2026-12-17T09:00:00.000Z"]]);
  });

  it("keeps the appointment to cancel while it is still beyond the lead time", () => {
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T05:00:00Z"),
        existing: { freed: [request(ELIGIBLE, "2026-12-15T09:00:00.000Z")] },
      }),
    );
    expect(plan.freedStart).toBe("2026-12-15T09:00:00.000Z");
    expect(plan.steps.map((step) => step.role)).not.toContain("freed");
  });

  it("gives their request to a patient a cut-short seed imported without one", () => {
    const plan = planSeed(
      input({
        existing: { later1: [], tagged1: [], followUp: [request(ELIGIBLE)] },
      }),
    );
    const roles = plan.steps.map((step) => step.role);
    expect(roles).toContain("later1");
    expect(roles).toContain("tagged1");
    expect(roles).toContain("followUp");
  });
});

describe("nextAppointment", () => {
  it("picks the earliest appointment starting at or after the moment", () => {
    const appointments = [
      { id: "c", start: "2026-12-17T09:00:00.000Z" },
      { id: "a", start: "2026-12-15T08:00:00.000Z" },
      { id: "b", start: "2026-12-15T09:00:00.000Z" },
    ];
    expect(
      nextAppointment(appointments, new Date("2026-12-15T09:00:00Z")),
    ).toEqual({ id: "b", start: "2026-12-15T09:00:00.000Z" });
    expect(
      nextAppointment(appointments, new Date("2026-12-18T00:00:00Z")),
    ).toBeUndefined();
  });
});
