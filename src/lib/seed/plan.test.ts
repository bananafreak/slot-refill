import { describe, expect, it } from "vitest";
import {
  nextAppointment,
  planSeed,
  type SeedInput,
  type Slot,
} from "./plan.ts";

const ELIGIBLE = "eligible-type";
const FOLLOW_UP = "follow-up-type";
const INTEREST = "interest-tag";
const CALENDAR = "calendar-1";

// Monday 14 Dec 2026, 10:00 in Prague.
const NOW = new Date("2026-12-14T09:00:00Z");

const slot = (start: string): Slot => ({
  start,
  end: new Date(new Date(start).getTime() + 30 * 60_000).toISOString(),
  calendarId: CALENDAR,
  windowId: "window-1",
});

/** Tuesdays and Thursdays at 10:00 Prague for six weeks from 15 Dec 2026. */
const CALENDAR_SLOTS: Slot[] = Array.from({ length: 12 }, (_, index) => {
  const day = Math.floor(index / 2) * 7 + (index % 2) * 2;
  return slot(new Date(Date.UTC(2026, 11, 15 + day, 9)).toISOString());
});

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

  it("books three later appointments of the eligible type, a week apart after the freed slot", () => {
    const plan = planSeed(
      input({
        eligibleSlots: [
          slot("2026-12-15T09:00:00.000Z"),
          slot("2026-12-17T09:00:00.000Z"),
          slot("2026-12-22T08:30:00.000Z"),
          slot("2026-12-22T09:00:00.000Z"),
          slot("2026-12-22T09:30:00.000Z"),
          slot("2026-12-30T09:00:00.000Z"),
          slot("2027-01-05T09:00:00.000Z"),
          slot("2027-01-07T09:00:00.000Z"),
        ],
      }),
    );
    const later = plan.steps
      .filter((step) => step.role.startsWith("later"))
      .map((step) => [step.role, step.kind === "book" && step.slot.start]);
    expect(later).toEqual([
      ["later1", "2026-12-22T09:00:00.000Z"],
      ["later2", "2026-12-30T09:00:00.000Z"],
      ["later3", "2027-01-05T09:00:00.000Z"],
    ]);
  });

  it("adds an eligible request with the interest tag and no appointment", () => {
    expect(planSeed(input()).steps).toContainEqual({
      role: "tagged",
      kind: "tag",
      typeId: ELIGIBLE,
      tagId: INTEREST,
    });
  });

  it("books the follow-up, of a type that is not eligible, on its first slot after the freed slot", () => {
    const plan = planSeed(
      input({
        followUpSlots: [
          slot("2026-12-15T08:00:00.000Z"),
          slot("2026-12-15T10:00:00.000Z"),
        ],
      }),
    );
    expect(plan.steps).toContainEqual({
      role: "followUp",
      kind: "book",
      typeId: FOLLOW_UP,
      slot: slot("2026-12-15T10:00:00.000Z"),
    });
  });

  it("plans nothing when every role is already in place", () => {
    const booked = (typeId: string, start: string) => [
      { id: `req-${start}`, typeId, tagIds: [], appointmentStarts: [start] },
    ];
    const plan = planSeed(
      input({
        existing: {
          freed: booked(ELIGIBLE, "2026-12-17T09:00:00.000Z"),
          later1: booked(ELIGIBLE, "2026-12-29T09:00:00.000Z"),
          later2: booked(ELIGIBLE, "2027-01-05T09:00:00.000Z"),
          later3: booked(ELIGIBLE, "2027-01-12T09:00:00.000Z"),
          tagged: [
            {
              id: "req-tagged",
              typeId: ELIGIBLE,
              tagIds: [INTEREST],
              appointmentStarts: [],
            },
          ],
          followUp: booked(FOLLOW_UP, "2026-12-22T09:00:00.000Z"),
        },
      }),
    );
    expect(plan).toEqual({
      freedStart: "2026-12-17T09:00:00.000Z",
      steps: [],
    });
  });

  it("after a demo rebooks only the cancelled appointment and a candidate who moved before it", () => {
    const booked = (start: string) => [
      {
        id: `req-${start}`,
        typeId: ELIGIBLE,
        tagIds: [],
        appointmentStarts: [start],
      },
    ];
    // The demo cancelled the freed appointment and later1 moved onto a slot the next day.
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T09:00:00Z"),
        existing: {
          freed: [
            {
              id: "req-freed",
              typeId: ELIGIBLE,
              tagIds: [],
              appointmentStarts: [],
            },
          ],
          later1: booked("2026-12-16T13:00:00.000Z"),
          later2: booked("2027-01-05T09:00:00.000Z"),
          later3: booked("2027-01-12T09:00:00.000Z"),
          tagged: [
            {
              id: "req-tagged",
              typeId: ELIGIBLE,
              tagIds: [INTEREST],
              appointmentStarts: [],
            },
          ],
          followUp: [
            {
              id: "req-follow-up",
              typeId: FOLLOW_UP,
              tagIds: [],
              appointmentStarts: ["2026-12-22T09:00:00.000Z"],
            },
          ],
        },
      }),
    );
    expect(plan.freedStart).toBe("2026-12-17T09:00:00.000Z");
    expect(
      plan.steps.map((step) => [
        step.role,
        step.kind === "book" && step.slot.start,
      ]),
    ).toEqual([
      ["freed", "2026-12-17T09:00:00.000Z"],
      ["later1", "2026-12-24T09:00:00.000Z"],
    ]);
  });

  it("keeps the appointment to cancel while it is still beyond the lead time", () => {
    const plan = planSeed(
      input({
        now: new Date("2026-12-15T05:00:00Z"),
        existing: {
          freed: [
            {
              id: "req-freed",
              typeId: ELIGIBLE,
              tagIds: [],
              appointmentStarts: ["2026-12-15T09:00:00.000Z"],
            },
          ],
        },
      }),
    );
    expect(plan.freedStart).toBe("2026-12-15T09:00:00.000Z");
    expect(plan.steps.map((step) => step.role)).not.toContain("freed");
  });

  it("tags the untagged request a failed run left behind instead of adding another", () => {
    const plan = planSeed(
      input({
        existing: {
          tagged: [
            {
              id: "req-left",
              typeId: ELIGIBLE,
              tagIds: [],
              appointmentStarts: [],
            },
          ],
        },
      }),
    );
    expect(plan.steps).toContainEqual({
      role: "tagged",
      kind: "tag",
      typeId: ELIGIBLE,
      tagId: INTEREST,
      requestId: "req-left",
    });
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
