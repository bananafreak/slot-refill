import { describe, expect, it } from "vitest";
import { planRun } from "./run.ts";
import type {
  CancelledReservation,
  Message,
  OpenSlot,
  PatientRequest,
  RunConfig,
  Snapshot,
  Trigger,
} from "./snapshot.ts";

// Scenarios in clinic words: a calendar, a request type, a patient with an appointment on a date,
// a tag, a message at a time. Times are Prague wall clock; December is UTC+1.

const at = (local: string) => new Date(`${local}:00+01:00`).toISOString();

const NOW = new Date(at("2026-12-14T09:00")); // Monday morning
const CALENDAR = "calendar-dr-novak";
const OTHER_CALENDAR = "calendar-dr-svoboda";
const EXAM = "type-exam"; // eligible
const OTHER_EXAM = "type-other-exam"; // eligible, another length
const BLOOD_TEST = "type-blood-test"; // not eligible
const TAGS = {
  interest: "tag-interest",
  optOut: "tag-opt-out",
  offerSent: "tag-offer-sent",
};

const CONFIG: RunConfig = {
  eligibleTypeIds: [EXAM, OTHER_EXAM],
  activeSince: new Date(at("2026-12-01T00:00")),
  minLeadHours: 3,
};

const plusMinutes = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

let ids = 0;
const nextId = (prefix: string) => `${prefix}-${++ids}`;

type CancelOptions = {
  id?: string;
  patientId?: string;
  calendarId?: string;
  typeId?: string;
  canceledAt?: string;
  requestId?: string;
};

/** The appointment a patient cancelled, starting at `start`. */
function cancelled(
  start: string,
  options: CancelOptions = {},
): CancelledReservation {
  return {
    id: options.id ?? nextId("cancelled"),
    requestId: options.requestId ?? nextId("request-of-canceller"),
    start,
    end: plusMinutes(start, 30),
    calendarId: options.calendarId ?? CALENDAR,
    canceledAt: options.canceledAt ?? at("2026-12-14T08:00"),
    note: null,
    typeId: options.typeId ?? EXAM,
    patientId: options.patientId ?? "patient-eva",
  };
}

/** The live calendar still has this time free. */
function openSlot(start: string, options: Partial<OpenSlot> = {}): OpenSlot {
  return {
    calendarId: CALENDAR,
    typeId: EXAM,
    start,
    end: plusMinutes(start, 30),
    windowId: "window-1",
    group: false,
    ...options,
  };
}

type RequestOptions = {
  id?: string;
  patientId?: string;
  typeId?: string;
  /** Active appointments; `[start, calendarId]` for another calendar. */
  appointments?: (string | [string, string])[];
  cancelledAppointments?: string[];
  tags?: string[];
  createdAt?: string;
  inClinic?: boolean;
  paymentStatus?: string;
  messages?: Message[];
  notes?: (string | null)[];
};

/** A patient's request: `name` is the patient, so two requests of one patient share it. */
function request(name: string, options: RequestOptions = {}): PatientRequest {
  const id = options.id ?? nextId(`request-${name}`);
  const active = (options.appointments ?? []).map((appointment, index) => {
    const [start, calendarId] =
      typeof appointment === "string" ? [appointment, CALENDAR] : appointment;
    return {
      id: nextId("reservation"),
      requestId: id,
      start,
      end: plusMinutes(start, 30),
      calendarId,
      canceledAt: null,
      note: options.notes?.[index] ?? null,
    };
  });
  const gone = (options.cancelledAppointments ?? []).map((start) => ({
    id: nextId("reservation"),
    requestId: id,
    start,
    end: plusMinutes(start, 30),
    calendarId: CALENDAR,
    canceledAt: at("2026-12-10T12:00"),
    note: null,
  }));
  return {
    id,
    patientId: options.patientId ?? `patient-${name}`,
    patientName: name,
    typeId: options.typeId ?? EXAM,
    createdAt: options.createdAt ?? at("2026-11-01T10:00"),
    inClinic: options.inClinic ?? true,
    paymentStatus: options.paymentStatus ?? null,
    tagIds: options.tags ?? [],
    reservations: [...active, ...gone],
    messages: options.messages ?? [],
  };
}

function snapshot(parts: Partial<Snapshot> = {}): Snapshot {
  return {
    now: NOW,
    cancelled: [],
    requests: [],
    openSlots: [],
    requestTypes: [
      { id: EXAM, calendarIds: [CALENDAR, OTHER_CALENDAR] },
      { id: OTHER_EXAM, calendarIds: [CALENDAR] },
      { id: BLOOD_TEST, calendarIds: [CALENDAR] },
    ],
    tags: TAGS,
    ...parts,
  };
}

const announced = (reservation: { id: string }): Trigger => ({
  kind: "announced",
  reservationId: reservation.id,
});

/** Patient names of the candidates in rank order, per freed slot. */
const ranking = (plan: ReturnType<typeof planRun>) =>
  plan.freedSlots.map((freed) =>
    freed.candidates.map((candidate) => candidate.patientName),
  );

describe("planRun: freed slots", () => {
  it("offers a patient's announced cancellation that is still free to a patient with a later appointment", () => {
    const slot = at("2026-12-15T10:00");
    const cancellation = cancelled(slot);
    const plan = planRun(
      snapshot({
        cancelled: [cancellation],
        openSlots: [openSlot(slot)],
        requests: [
          request("Lucie", { appointments: [at("2026-12-22T10:00")] }),
        ],
      }),
      announced(cancellation),
      CONFIG,
    );

    expect(plan.freedSlots).toHaveLength(1);
    expect(plan.freedSlots[0]?.slot).toMatchObject({
      start: slot,
      calendarId: CALENDAR,
      typeId: EXAM,
      windowId: "window-1",
      source: "announced",
    });
    expect(ranking(plan)).toEqual([["Lucie"]]);
  });
});

describe("planRun: which cancellations become freed slots", () => {
  const slot = at("2026-12-15T10:00");
  const lucie = () =>
    request("Lucie", { appointments: [at("2026-12-22T10:00")] });

  /** The freed slots' starts and why each other cancellation was left. */
  function outcome(
    cancellations: CancelledReservation[],
    trigger: Trigger,
    parts: Partial<Snapshot> = {},
  ) {
    const plan = planRun(
      snapshot({
        cancelled: cancellations,
        openSlots: cancellations.map((c) =>
          openSlot(c.start, { calendarId: c.calendarId, typeId: c.typeId }),
        ),
        requests: [lucie()],
        ...parts,
      }),
      trigger,
      CONFIG,
    );
    return {
      freed: plan.freedSlots.map((freed) => freed.slot.start),
      notFreed: plan.notFreed.map((left) => [left.start, left.reason]),
    };
  }

  it("never starts a cancellation nobody announced from the sweep (a clinic's cancel looks the same)", () => {
    expect(outcome([cancelled(slot)], { kind: "sweep" })).toEqual({
      freed: [],
      notFreed: [[slot, "not-announced"]],
    });
  });

  it("leaves a time the front desk already filled", () => {
    const cancellation = cancelled(slot);
    expect(
      outcome([cancellation], announced(cancellation), { openSlots: [] }),
    ).toEqual({
      freed: [],
      notFreed: [[slot, "taken"]],
    });
  });

  it("leaves a time that is free only as a group event's seat", () => {
    const cancellation = cancelled(slot);
    expect(
      outcome([cancellation], announced(cancellation), {
        openSlots: [openSlot(slot, { group: true, windowId: null })],
      }),
    ).toEqual({ freed: [], notFreed: [[slot, "group-slot"]] });
  });

  it("leaves a cancellation from before the switch-on date", () => {
    const cancellation = cancelled(slot, {
      canceledAt: at("2026-11-30T23:59"),
    });
    expect(outcome([cancellation], announced(cancellation))).toEqual({
      freed: [],
      notFreed: [[slot, "before-switch-on"]],
    });
  });

  it("leaves a request type the clinic has not made eligible", () => {
    const cancellation = cancelled(slot, { typeId: BLOOD_TEST });
    expect(outcome([cancellation], announced(cancellation))).toEqual({
      freed: [],
      notFreed: [[slot, "not-eligible"]],
    });
  });

  it("leaves a slot starting within the 3-hour lead time, and offers one starting exactly at it", () => {
    const tooSoon = cancelled(at("2026-12-14T11:59"));
    const justInTime = cancelled(at("2026-12-14T12:00"));
    expect(outcome([tooSoon], announced(tooSoon))).toEqual({
      freed: [],
      notFreed: [[at("2026-12-14T11:59"), "within-lead-time"]],
    });
    expect(outcome([justInTime], announced(justInTime)).freed).toEqual([
      at("2026-12-14T12:00"),
    ]);
  });

  it("counts the lead time in real hours across the spring clock change", () => {
    // Sunday 28 March 2027: at 02:00 the clocks jump to 03:00.
    const now = new Date("2027-03-28T00:30:00+01:00");
    const twoHoursAhead = cancelled("2027-03-28T01:30:00.000Z"); // 03:30 summer time
    const threeHoursAhead = cancelled("2027-03-28T02:30:00.000Z"); // 04:30 summer time
    const run = (c: CancelledReservation) =>
      planRun(
        snapshot({
          now,
          cancelled: [c],
          openSlots: [openSlot(c.start)],
          requests: [],
        }),
        announced(c),
        CONFIG,
      );
    expect(run(twoHoursAhead).notFreed.map((left) => left.reason)).toEqual([
      "within-lead-time",
    ]);
    expect(run(threeHoursAhead).freedSlots).toHaveLength(1);
  });

  it("offers slots in the next 60 days by the Prague calendar, also across the clock change", () => {
    const now = new Date("2027-03-01T09:00:00+01:00");
    const lastDay = cancelled("2027-04-30T09:00:00+02:00");
    const afterIt = cancelled("2027-04-30T09:30:00+02:00");
    const run = (c: CancelledReservation) =>
      planRun(
        snapshot({ now, cancelled: [c], openSlots: [openSlot(c.start)] }),
        announced(c),
        CONFIG,
      );
    expect(run(lastDay).freedSlots).toHaveLength(1);
    expect(run(afterIt).notFreed.map((left) => left.reason)).toEqual([
      "beyond-window",
    ]);
  });

  it("makes one freed slot of a time that was booked and freed twice", () => {
    const first = cancelled(slot, { canceledAt: at("2026-12-13T10:00") });
    const second = cancelled(slot, { canceledAt: at("2026-12-14T08:00") });
    const plan = planRun(
      snapshot({
        cancelled: [first, second],
        openSlots: [openSlot(slot)],
        requests: [lucie()],
      }),
      announced(second),
      CONFIG,
    );
    expect(plan.freedSlots.map((freed) => freed.slot.reservationIds)).toEqual([
      [first.id, second.id],
    ]);
    expect(plan.notFreed).toEqual([]);
  });

  it("keeps going with a time our own move freed, from the sweep", () => {
    // Lucie accepted 15 Dec; her 22 Dec appointment was moved and is free now.
    const old = at("2026-12-22T10:00");
    const lucieMoved = request("Lucie", {
      appointments: [at("2026-12-15T10:00")],
      notes: [
        "Pacient volal. přesunuto z termínu 22. 12. 2026 10:00; nabídnuto 3, pozdě 0",
      ],
    });
    const freedByMove = cancelled(old, {
      requestId: lucieMoved.id,
      patientId: lucieMoved.patientId,
    });
    const plan = planRun(
      snapshot({
        cancelled: [freedByMove],
        openSlots: [openSlot(old)],
        requests: [lucieMoved],
      }),
      { kind: "sweep" },
      CONFIG,
    );
    expect(
      plan.freedSlots.map((freed) => [freed.slot.start, freed.slot.source]),
    ).toEqual([[old, "our-move"]]);
  });

  it("takes at most 10 freed slots in one run, nearest first", () => {
    const dayNumbers = Array.from({ length: 12 }, (_, index) => 30 - index);
    const days = dayNumbers.map((day) => at(`2026-12-${day}T10:00`));
    // Twelve patients each moved earlier by us, each leaving a later time free.
    const moved = days.map((_, index) =>
      request(`moved-${index}`, {
        appointments: [at("2026-12-15T08:00")],
        notes: [`přesunuto z termínu ${dayNumbers[index]}. 12. 2026 10:00`],
      }),
    );
    const plan = planRun(
      snapshot({
        cancelled: days.map((start, index) =>
          cancelled(start, {
            requestId: moved[index]?.id,
            patientId: moved[index]?.patientId,
          }),
        ),
        openSlots: days.map((start) => openSlot(start)),
        requests: moved,
      }),
      { kind: "sweep" },
      CONFIG,
    );
    expect(plan.freedSlots.map((freed) => freed.slot.start)).toEqual(
      [...days].reverse().slice(0, 10),
    );
    expect(plan.notFreed.map((left) => [left.start, left.reason])).toEqual([
      [at("2026-12-29T10:00"), "next-run"],
      [at("2026-12-30T10:00"), "next-run"],
    ]);
  });
});

describe("planRun: candidates for a freed slot", () => {
  const slot = at("2026-12-15T10:00");

  /** Plans an announced cancellation of `slot` in the doctor's calendar with these requests. */
  function plan(requests: PatientRequest[], parts: Partial<Snapshot> = {}) {
    const cancellation = cancelled(slot, { patientId: "patient-Eva" });
    return planRun(
      snapshot({
        cancelled: [cancellation],
        openSlots: [openSlot(slot)],
        requests,
        ...parts,
      }),
      announced(cancellation),
      CONFIG,
    );
  }
  const skipped = (result: ReturnType<typeof planRun>) =>
    result.freedSlots.flatMap((freed) =>
      freed.skipped.map((skip) => [skip.patientName, skip.reason]),
    );

  describe("calendar (ADR-002)", () => {
    it("takes later appointments of the slot's type in the slot's calendar only", () => {
      const result = plan([
        request("Lucie", { appointments: [at("2026-12-22T10:00")] }),
        request("Tomáš", {
          appointments: [[at("2026-12-22T10:00"), OTHER_CALENDAR]],
        }),
        request("Alena", {
          typeId: OTHER_EXAM,
          appointments: [at("2026-12-22T11:00")],
        }),
        request("Karel", {
          typeId: BLOOD_TEST,
          appointments: [at("2026-12-22T12:00")],
        }),
      ]);
      expect(ranking(result)).toEqual([["Lucie"]]);
    });

    it("takes a tagged request without an appointment, but not one with an appointment in another calendar", () => {
      const result = plan([
        request("Hana", { tags: [TAGS.interest] }),
        request("Ivana", {
          tags: [TAGS.interest],
          appointments: [[at("2026-12-22T10:00"), OTHER_CALENDAR]],
        }),
      ]);
      expect(ranking(result)).toEqual([["Hana"]]);
    });

    it("takes a tagged request without an appointment only for a calendar its type allows", () => {
      const result = plan([request("Hana", { tags: [TAGS.interest] })], {
        requestTypes: [{ id: EXAM, calendarIds: [OTHER_CALENDAR] }],
      });
      expect(ranking(result)).toEqual([[]]);
    });

    it("counts a tagged request whose appointments were all cancelled as one without an appointment", () => {
      const result = plan([
        request("Hana", {
          tags: [TAGS.interest],
          cancelledAppointments: [at("2026-12-20T10:00")],
        }),
      ]);
      expect(ranking(result)).toEqual([["Hana"]]);
    });
  });

  it("takes only appointments after the slot and up to 6 months ahead", () => {
    const result = plan([
      request("Earlier", { appointments: [at("2026-12-15T09:00")] }),
      request("SameTime", { appointments: [slot] }),
      request("InSixMonths", {
        appointments: ["2027-06-14T07:00:00.000Z"] /* 9:00 summer time */,
      }),
      request("Beyond", { appointments: ["2027-06-14T07:30:00.000Z"] }),
    ]);
    expect(ranking(result)).toEqual([["InSixMonths"]]);
  });

  it("ends the 6 months on the last day of a shorter month", () => {
    // 31 August + 6 months is the end of February, not 2 March.
    const now = new Date("2027-08-31T09:00:00+02:00");
    const freedAt = "2027-09-01T10:00:00+02:00";
    const cancellation = cancelled(freedAt);
    const result = planRun(
      snapshot({
        now,
        cancelled: [cancellation],
        openSlots: [openSlot(freedAt)],
        requests: [
          request("LastDay", { appointments: ["2028-02-29T08:00:00+01:00"] }),
          request("March", { appointments: ["2028-03-01T08:00:00+01:00"] }),
        ],
      }),
      announced(cancellation),
      CONFIG,
    );
    expect(ranking(result)).toEqual([["LastDay"]]);
  });

  it("ranks untagged candidates by their latest appointment first", () => {
    const result = plan([
      request("Lucie", { appointments: [at("2026-12-22T10:00")] }),
      request("Petr", { appointments: [at("2027-01-25T10:00")] }),
      request("Tomáš", { appointments: [at("2026-12-29T10:00")] }),
    ]);
    expect(ranking(result)).toEqual([["Petr", "Tomáš", "Lucie"]]);
  });

  it("puts the queue first, ordered by our 'jste v pořadí' message, else by when the request was created", () => {
    const queued = (createdAt: string): Message => ({
      createdAt,
      senderType: "STAFF",
      origin: "API",
      text: "Tento termín už je obsazený. Jste v pořadí na další uvolněný termín.",
    });
    const result = plan([
      request("Petr", { appointments: [at("2027-01-25T10:00")] }),
      // Tagged by the clinic on 1 Dec, no message.
      request("Hana", {
        tags: [TAGS.interest],
        createdAt: at("2026-12-01T10:00"),
      }),
      // Request from October, but queued by a late acceptance on 10 Dec.
      request("Ivana", {
        tags: [TAGS.interest],
        createdAt: at("2026-10-01T10:00"),
        messages: [queued(at("2026-12-10T10:00"))],
      }),
      // Queued on 5 Dec, and again later: the first time keeps her place.
      request("Lucie", {
        tags: [TAGS.interest],
        appointments: [at("2026-12-22T10:00")],
        createdAt: at("2026-12-07T10:00"),
        messages: [
          queued(at("2026-12-05T10:00")),
          queued(at("2026-12-12T10:00")),
        ],
      }),
    ]);
    expect(ranking(result)).toEqual([["Hana", "Lucie", "Ivana", "Petr"]]);
  });

  it("does not take a queue message written by hand or by the patient as ours", () => {
    const text = "Jste v pořadí na další uvolněný termín.";
    const result = plan([
      request("Hana", {
        tags: [TAGS.interest],
        createdAt: at("2026-12-03T10:00"),
      }),
      request("Ivana", {
        tags: [TAGS.interest],
        createdAt: at("2026-12-06T10:00"),
        messages: [
          {
            createdAt: at("2026-12-01T10:00"),
            senderType: "STAFF",
            origin: "UI",
            text,
          },
          {
            createdAt: at("2026-12-01T11:00"),
            senderType: "PATIENT",
            origin: "API",
            text,
          },
        ],
      }),
    ]);
    expect(ranking(result)).toEqual([["Hana", "Ivana"]]);
  });

  describe("skips", () => {
    it("skips a patient who opted out, on any of their requests", () => {
      const result = plan([
        request("Lucie", { appointments: [at("2026-12-22T10:00")] }),
        request("Lucie", { tags: [TAGS.optOut], typeId: OTHER_EXAM }),
        request("Tomáš", {
          appointments: [at("2026-12-29T10:00")],
          tags: [TAGS.optOut],
        }),
      ]);
      expect(ranking(result)).toEqual([[]]);
      expect(skipped(result)).toEqual([
        ["Lucie", "opted-out"],
        ["Tomáš", "opted-out"],
      ]);
    });

    it("skips a request with a series of appointments ahead", () => {
      const result = plan([
        request("Alena", {
          appointments: [at("2026-12-22T10:00"), at("2027-01-05T10:00")],
        }),
      ]);
      expect(skipped(result)).toEqual([["Alena", "series"]]);
    });

    it("skips a sister clinic's request and one awaiting payment", () => {
      const result = plan([
        request("Martin", {
          appointments: [at("2026-12-22T10:00")],
          inClinic: false,
        }),
        request("Jana", {
          appointments: [at("2026-12-29T10:00")],
          paymentStatus: "UNPAID",
        }),
        request("Paid", {
          appointments: [at("2027-01-05T10:00")],
          paymentStatus: "PAID",
        }),
      ]);
      expect(ranking(result)).toEqual([["Paid"]]);
      expect(skipped(result)).toEqual([
        ["Martin", "sister-clinic"],
        ["Jana", "payment"],
      ]);
    });

    it("skips the patient who freed the slot", () => {
      const result = plan([
        request("Eva", { tags: [TAGS.interest], patientId: "patient-Eva" }),
      ]);
      expect(skipped(result)).toEqual([["Eva", "freed-it"]]);
    });

    it("skips a tagged request whose appointment has already taken place", () => {
      const result = plan([
        request("Hana", {
          tags: [TAGS.interest],
          appointments: [at("2026-12-10T10:00")],
        }),
      ]);
      expect(skipped(result)).toEqual([["Hana", "appointment-passed"]]);
    });

    it("keeps one request per patient: the best-ranked", () => {
      const result = plan([
        request("Petr", {
          id: "petr-later",
          appointments: [at("2027-01-25T10:00")],
        }),
        request("Petr", {
          id: "petr-earlier",
          appointments: [at("2026-12-22T10:00")],
        }),
        request("Lucie", { appointments: [at("2027-01-04T10:00")] }),
      ]);
      expect(result.freedSlots[0]?.candidates.map((c) => c.requestId)).toEqual([
        "petr-later",
        expect.stringContaining("request-Lucie"),
      ]);
      expect(skipped(result)).toEqual([["Petr", "another-request"]]);
    });
  });
});
