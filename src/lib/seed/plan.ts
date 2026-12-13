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
 * the next five two days after each of the first five weeks (ticket 10: more to offer to).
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
] as const;
/** Appointments soon after the freed slot, for the demo to cancel any of (ticket 10). */
const SOON_ROLES = ["soon1", "soon2", "soon3", "soon4", "soon5"] as const;
/** Candidates with the interest tag and no appointment. */
const TAGGED_ROLES = ["tagged1", "tagged2"] as const;

export type SeedRole =
  | "freed"
  | (typeof LATER_ROLES)[number]
  | (typeof TAGGED_ROLES)[number]
  | (typeof SOON_ROLES)[number]
  | "followUp";

export type SeedStep =
  /** Create a request with an appointment on the slot. */
  | { role: SeedRole; kind: "book"; typeId: string; slot: Slot }
  /** Create a request without an appointment and give it the tag. */
  | { role: SeedRole; kind: "tag"; typeId: string; tagId: string };

export type SeedInput = {
  now: Date;
  eligibleTypeId: string;
  followUpTypeId: string;
  interestTagId: string;
  /** No slot starting sooner is offered (MIN_LEAD_HOURS), so an appointment that close is spent. */
  minLeadHours: number;
  /** The requests of each seeded patient in the clinic; a role without an entry is not imported. */
  existing: Partial<Record<SeedRole, SeededRequest[]>>;
  eligibleSlots: Slot[];
  followUpSlots: Slot[];
  /**
   * Cancelled appointments ahead, of any cycle: a free slot overlapping one of these times is
   * freed and still in play, so the next appointment to cancel never takes it (ticket 10).
   */
  freedInPlay?: { start: string; end: string }[];
  /** A demo cycle (ticket 10): only the appointment to cancel, nothing else the roster lacks. */
  cycleOnly?: boolean;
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

export function planSeed(input: SeedInput): SeedPlan {
  const { existing, eligibleTypeId, followUpTypeId } = input;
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
  const hasRequest = (role: SeedRole, typeId: string) =>
    existing[role]?.some((request) => request.typeId === typeId) ?? false;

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
  if (input.cycleOnly) return { freedStart, steps };

  // The rest only for a patient who has never had their request.
  // An appointment to cancel already in place holds its time too.
  if (!steps.some((step) => step.role === "freed")) {
    const start = toMs(freedStart);
    used.push({ start, end: start + 1 });
  }
  for (const [index, role] of LATER_ROLES.entries()) {
    if (hasRequest(role, eligibleTypeId)) continue;
    const from =
      toMs(freedStart) +
      (index < 6 ? (index + 1) * WEEK : (index - 5) * WEEK + 2 * DAY);
    book(role, eligibleTypeId, firstFrom(unused(input.eligibleSlots), from));
  }
  for (const role of SOON_ROLES) {
    if (hasRequest(role, eligibleTypeId)) continue;
    const after = toMs(freedStart) + 1;
    book(role, eligibleTypeId, firstFrom(unused(input.eligibleSlots), after));
  }
  for (const role of TAGGED_ROLES) {
    if (hasRequest(role, eligibleTypeId)) continue;
    steps.push({
      role,
      kind: "tag",
      typeId: eligibleTypeId,
      tagId: input.interestTagId,
    });
  }
  if (!hasRequest("followUp", followUpTypeId)) {
    const afterFreed = toMs(freedStart) + 1;
    book(
      "followUp",
      followUpTypeId,
      firstFrom(unused(input.followUpSlots), afterFreed),
    );
  }
  return { freedStart, steps };
}
