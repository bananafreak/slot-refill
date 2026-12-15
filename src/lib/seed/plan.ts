// The test data plan (ticket 02): what the seed still has to create so the test clinic holds the
// roster and the next appointment to cancel. Pure, and it never restores anything a demo cycle
// used: a patient who already has a request of their type is left alone, so their answers, moves
// and tags carry over to the next cycle.

export type Slot = {
  start: string;
  end: string;
  calendarId: string;
  windowId: string | null;
};

/** One request of a seeded patient: its type and the starts of its active appointments. */
export type SeededRequest = {
  typeId: string;
  appointmentStarts: string[];
};

/**
 * Candidates with a later appointment: the first six one to six weeks after the first freed slot,
 * the next five two days after each of the first five weeks (ticket 10: more to offer to), the
 * last four three days after each of the first four weeks (the two types a clinic may switch on).
 */
const LATER_ROLES = [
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
  "later12",
  "later13",
  "later14",
  "later15",
] as const;
/** Appointments soon after the freed slot, for the demo to cancel any of (ticket 10). */
const SOON_ROLES = [
  "soon1",
  "soon2",
  "soon3",
  "soon4",
  "soon5",
  "soon6",
  "soon7",
] as const;
/** Candidates with the interest tag and no appointment. */
const TAGGED_ROLES = ["tagged1", "tagged2"] as const;
/** Requests of the type that is never moved (not eligible): never candidates, never offered. */
const FOLLOW_UP_ROLES = ["followUp", "followUp2", "followUp3"] as const;

/**
 * The seed's request types (ticket 10): three eligible ones, so a freed slot goes only to its own
 * type's candidates; two the clinic may switch on in its settings (ticket 13), whose patients
 * become candidates only then; and one that is never moved.
 */
export type SeedType =
  | "eligible"
  | "work"
  | "driving"
  | "health"
  | "school"
  | "followUp";

/** Each role's type: the weekly candidates and the patient who cancels take the main one. */
export const ROLE_TYPE: Record<SeedRole, SeedType> = {
  freed: "eligible",
  later1: "eligible",
  later2: "eligible",
  later3: "eligible",
  later4: "eligible",
  later5: "eligible",
  later6: "eligible",
  later7: "work",
  later8: "driving",
  later9: "work",
  later10: "driving",
  later11: "work",
  later12: "health",
  later13: "school",
  later14: "health",
  later15: "school",
  soon1: "eligible",
  soon2: "work",
  soon3: "driving",
  soon4: "eligible",
  soon5: "work",
  soon6: "health",
  soon7: "school",
  tagged1: "eligible",
  tagged2: "eligible",
  followUp: "followUp",
  followUp2: "followUp",
  followUp3: "followUp",
};

export type SeedRole =
  | "freed"
  | (typeof LATER_ROLES)[number]
  | (typeof TAGGED_ROLES)[number]
  | (typeof SOON_ROLES)[number]
  | (typeof FOLLOW_UP_ROLES)[number];

export type SeedStep =
  /** Create a request with an appointment on the slot. */
  | { role: SeedRole; kind: "book"; typeId: string; slot: Slot }
  /** Create a request without an appointment and give it the tag. */
  | { role: SeedRole; kind: "tag"; typeId: string; tagId: string };

export type SeedInput = {
  now: Date;
  eligibleTypeId: string;
  workTypeId: string;
  drivingTypeId: string;
  healthTypeId: string;
  schoolTypeId: string;
  followUpTypeId: string;
  interestTagId: string;
  /** No slot starting sooner is offered (MIN_LEAD_HOURS), so an appointment that close is spent. */
  minLeadHours: number;
  /** The requests of each seeded patient in the clinic; a role without an entry is not imported. */
  existing: Partial<Record<SeedRole, SeededRequest[]>>;
  eligibleSlots: Slot[];
  workSlots: Slot[];
  drivingSlots: Slot[];
  healthSlots: Slot[];
  schoolSlots: Slot[];
  followUpSlots: Slot[];
  /**
   * Cancelled appointments ahead, of any cycle: a free slot overlapping one of these times is
   * freed and still in play, so the next appointment to cancel never takes it (ticket 10).
   */
  freedInPlay?: { start: string; end: string }[];
};

export type SeedPlan = { freedStart: string; steps: SeedStep[] };

const HOUR = 60 * 60_000;
/** How far ahead a new appointment to cancel is booked, to leave time before cancelling it. */
const FREED_BOOKING_LEAD = 24 * HOUR;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

const toMs = (iso: string) => new Date(iso).getTime();

const firstFrom = (slots: Slot[], from: number) =>
  slots.find((slot) => toMs(slot.start) >= from);

/**
 * The earliest appointment starting at or after `from`. The seed and the cancel script both
 * use it, so the appointment the seed counts as "to cancel" is the one that gets cancelled.
 */
export function nextAppointment<T extends { start: string }>(
  appointments: T[],
  from: Date,
): T | undefined {
  return appointments
    .filter((appointment) => toMs(appointment.start) >= from.getTime())
    .sort((a, b) => toMs(a.start) - toMs(b.start))[0];
}

/** How long after the first freed slot the later candidate at this index is booked. */
const laterOffset = (index: number) =>
  index < 6
    ? (index + 1) * WEEK
    : index < 11
      ? (index - 5) * WEEK + 2 * DAY
      : (index - 10) * WEEK + 3 * DAY;

export function planSeed(input: SeedInput): SeedPlan {
  const { existing, eligibleTypeId } = input;
  const typeIds: Record<SeedType, string> = {
    eligible: eligibleTypeId,
    work: input.workTypeId,
    driving: input.drivingTypeId,
    health: input.healthTypeId,
    school: input.schoolTypeId,
    followUp: input.followUpTypeId,
  };
  const slotsOf: Record<SeedType, Slot[]> = {
    eligible: input.eligibleSlots,
    work: input.workSlots,
    driving: input.drivingSlots,
    health: input.healthSlots,
    school: input.schoolSlots,
    followUp: input.followUpSlots,
  };
  const steps: SeedStep[] = [];
  // One patient per time: the request types share the calendar, so a slot overlapping one booked
  // here is gone for the next role, whatever its type.
  const used: { start: number; end: number }[] = [];
  const book = (role: SeedRole, typeId: string, slot: Slot | undefined) => {
    if (!slot) {
      throw new Error(`No available slot for the seeded ${role} appointment`);
    }
    used.push({ start: toMs(slot.start), end: toMs(slot.end) });
    steps.push({ role, kind: "book", typeId, slot });
    return slot.start;
  };
  const unused = (slots: Slot[]) =>
    slots.filter(
      (slot) =>
        !used.some(
          (taken) =>
            toMs(slot.start) < taken.end && taken.start < toMs(slot.end),
        ),
    );
  const typeOf = (role: SeedRole) => typeIds[ROLE_TYPE[role]];
  const hasRequest = (role: SeedRole) =>
    existing[role]?.some((request) => request.typeId === typeOf(role)) ?? false;
  /** The role's first free slot of its type from `from` on. */
  const bookFrom = (role: SeedRole, from: number) =>
    book(role, typeOf(role), firstFrom(unused(slotsOf[ROLE_TYPE[role]]), from));

  // The one rule that runs every cycle: an appointment to cancel beyond the lead time.
  const now = input.now.getTime();
  const freedAhead = (existing.freed ?? [])
    .filter((request) => request.typeId === eligibleTypeId)
    .flatMap((request) =>
      request.appointmentStarts.map((start) => ({ start })),
    );
  const inPlay = input.freedInPlay ?? [];
  const overlapsInPlay = (slot: Slot) =>
    inPlay.some(
      (freed) =>
        toMs(slot.start) < toMs(freed.end) &&
        toMs(freed.start) < toMs(slot.end),
    );
  const lead = input.minLeadHours * HOUR;
  const freedStart =
    nextAppointment(freedAhead, new Date(now + lead))?.start ??
    book(
      "freed",
      eligibleTypeId,
      // Never sooner than the lead time, or the cancel script would not count it as in place.
      firstFrom(
        input.eligibleSlots.filter((slot) => !overlapsInPlay(slot)),
        now + Math.max(FREED_BOOKING_LEAD, lead),
      ),
    );

  // The rest only for a patient who has never had their request.
  // An appointment to cancel already in place holds its time too.
  if (!steps.some((step) => step.role === "freed")) {
    const start = toMs(freedStart);
    used.push({ start, end: start + 1 });
  }
  for (const [index, role] of LATER_ROLES.entries()) {
    if (hasRequest(role)) continue;
    bookFrom(role, toMs(freedStart) + laterOffset(index));
  }
  for (const role of SOON_ROLES) {
    if (!hasRequest(role)) bookFrom(role, toMs(freedStart) + 1);
  }
  for (const role of TAGGED_ROLES) {
    if (hasRequest(role)) continue;
    steps.push({
      role,
      kind: "tag",
      typeId: eligibleTypeId,
      tagId: input.interestTagId,
    });
  }
  for (const role of FOLLOW_UP_ROLES) {
    if (!hasRequest(role)) bookFrom(role, toMs(freedStart) + 1);
  }
  return { freedStart, steps };
}
