// The test data plan (ticket 02): what the seed still has to create so the test clinic holds one
// appointment to cancel, candidates for its freed slot and a request that must not be one.
// Pure: it compares what the seeded patients already have with the available slots and returns
// the missing steps, so running the seed twice creates nothing twice.

export type Slot = {
  start: string;
  end: string;
  calendarId: string;
  windowId: string | null;
};

/** One request of a seeded patient: its type, tags and the starts of its active appointments. */
export type SeededRequest = {
  id: string;
  typeId: string;
  tagIds: string[];
  appointmentStarts: string[];
};

/** Candidates with a later appointment, booked a week, two and three weeks after the freed slot. */
const LATER_ROLES = ["later1", "later2", "later3"] as const;

export type SeedRole =
  | "freed"
  | (typeof LATER_ROLES)[number]
  | "tagged"
  | "followUp";

export type SeedStep =
  /** Create a request with an appointment on the slot. */
  | { role: SeedRole; kind: "book"; typeId: string; slot: Slot }
  /** Give the tag to a request without an appointment: this one, or a new one when absent. */
  | {
      role: SeedRole;
      kind: "tag";
      typeId: string;
      tagId: string;
      requestId?: string;
    };

export type SeedInput = {
  now: Date;
  eligibleTypeId: string;
  followUpTypeId: string;
  interestTagId: string;
  /** No slot starting sooner is offered (MIN_LEAD_HOURS), so an appointment that close is spent. */
  minLeadHours: number;
  existing: Partial<Record<SeedRole, SeededRequest[]>>;
  eligibleSlots: Slot[];
  followUpSlots: Slot[];
};

export type SeedPlan = { freedStart: string; steps: SeedStep[] };

const HOUR = 60 * 60_000;
/** How far ahead a new appointment to cancel is booked, to leave time before cancelling it. */
const FREED_BOOKING_LEAD = 24 * HOUR;
const WEEK = 7 * 24 * HOUR;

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

/** The earliest start among the role's appointments of the type that begin at or after `from`. */
function bookedFrom(
  requests: SeededRequest[] = [],
  typeId: string,
  from: number,
): string | undefined {
  const starts = requests
    .filter((request) => request.typeId === typeId)
    .flatMap((request) =>
      request.appointmentStarts.map((start) => ({ start })),
    );
  return nextAppointment(starts, new Date(from))?.start;
}

export function planSeed(input: SeedInput): SeedPlan {
  const { existing, eligibleTypeId, followUpTypeId } = input;
  const steps: SeedStep[] = [];
  const book = (role: SeedRole, typeId: string, slot: Slot | undefined) => {
    if (!slot)
      throw new Error(`No free slot for the seeded ${role} appointment`);
    steps.push({ role, kind: "book", typeId, slot });
    return slot.start;
  };

  const now = input.now.getTime();
  const freedStart =
    bookedFrom(
      existing.freed,
      eligibleTypeId,
      now + input.minLeadHours * HOUR,
    ) ??
    book(
      "freed",
      eligibleTypeId,
      firstFrom(input.eligibleSlots, now + FREED_BOOKING_LEAD),
    );
  const afterFreed = toMs(freedStart) + 1;

  for (const [index, role] of LATER_ROLES.entries()) {
    if (bookedFrom(existing[role], eligibleTypeId, afterFreed)) continue;
    const from = toMs(freedStart) + (index + 1) * WEEK;
    book(role, eligibleTypeId, firstFrom(input.eligibleSlots, from));
  }

  const unbooked = (existing.tagged ?? []).filter(
    (request) =>
      request.typeId === eligibleTypeId &&
      request.appointmentStarts.length === 0,
  );
  if (
    !unbooked.some((request) => request.tagIds.includes(input.interestTagId))
  ) {
    // A run that created the request but failed to tag it left it behind: tag that one.
    const leftBehind = unbooked[0]?.id;
    steps.push({
      role: "tagged",
      kind: "tag",
      typeId: eligibleTypeId,
      tagId: input.interestTagId,
      ...(leftBehind ? { requestId: leftBehind } : {}),
    });
  }

  if (!bookedFrom(existing.followUp, followUpTypeId, afterFreed)) {
    book(
      "followUp",
      followUpTypeId,
      firstFrom(input.followUpSlots, afterFreed),
    );
  }
  return { freedStart, steps };
}
