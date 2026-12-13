import { addPragueCalendar } from "../prague-time.ts";
import type { FreedSlot } from "./freed-slots.ts";
import { isQueueMessage } from "./marks.ts";
import type { PatientRequest, Reservation, Snapshot } from "./snapshot.ts";

// Candidates for one freed slot (ADR-002), best first. A candidate is a request of the slot's
// request type with a later active appointment in the slot's calendar. A tagged request without
// an appointment is skipped until the offer link can book one. Whether the request is done plays no part
// (spec: Done requests). Tagged candidates form the queue and go first, by time of interest; the
// rest follow, latest appointment first.

/** Candidates' appointments are taken up to this many months ahead (spec: 6). */
export const HORIZON_MONTHS = 6;

export type Candidate = Who & {
  /** Carries the interest tag: in the queue. */
  inQueue: boolean;
  /** A tagged candidate's place in the queue: our "jste v pořadí" message, else the request's creation. */
  interestAt: string | null;
  /** The appointment a move would bring forward; null for a tagged request without one. */
  appointment: { id: string; start: string } | null;
};

export type SkipReason =
  | "opted-out"
  | "series"
  | "sister-clinic"
  | "payment"
  | "freed-it"
  | "appointment-passed"
  | "no-appointment"
  | "another-request";

/** A request that fits the slot but is left out, and why. */
export type Skipped = Who & { reason: SkipReason };

export type Candidates = { candidates: Candidate[]; skipped: Skipped[] };

const ms = (iso: string) => Date.parse(iso);

/**
 * Invoices still waiting for the patient: the API refuses to move such a request. Medevio leaves
 * requests awaiting payment out of its request search, but the reservation search does not say.
 */
const UNPAID = new Set(["UNPAID", "PARTIALLY_PAID"]);

export function findCandidates(
  slot: FreedSlot,
  snapshot: Snapshot,
): Candidates {
  const optedOut = optedOutPatients(snapshot);
  const fits: Candidate[] = [];
  const skipped: Skipped[] = [];
  for (const request of snapshot.requests) {
    const fit = assess(request, slot, snapshot);
    if (!fit) continue;
    const reason =
      typeof fit === "string"
        ? fit
        : ruleOut(request, slot.freedByPatientIds, optedOut);
    if (reason) skipped.push(skip(whoOf(request), reason));
    else if (typeof fit !== "string") fits.push(fit);
  }

  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const candidate of fits.sort(byRank)) {
    if (seen.has(candidate.patientId)) {
      skipped.push(skip(candidate, "another-request"));
      continue;
    }
    seen.add(candidate.patientId);
    candidates.push(candidate);
  }
  return { candidates, skipped };
}

/** Opt-out holds for the patient: a tag on any of their requests. */
export const optedOutPatients = (snapshot: Snapshot) =>
  new Set(
    snapshot.requests
      .filter((request) => request.tagIds.includes(snapshot.tags.optOut))
      .map((request) => request.patientId),
  );

/**
 * Whether the request fits the slot at all: a candidate, a fit the rules must skip (a series, a
 * tagged request whose visit is over), or null for a request that has nothing to do with it.
 */
function assess(
  request: PatientRequest,
  slot: FreedSlot,
  snapshot: Snapshot,
): Candidate | "series" | "appointment-passed" | "no-appointment" | null {
  if (request.typeId !== slot.typeId) return null;
  const tagged = request.tagIds.includes(snapshot.tags.interest);
  const now = snapshot.now.getTime();
  const active = request.reservations.filter((r) => !r.canceledAt);
  const ahead = active.filter((r) => ms(r.start) > now);
  const candidate = (appointment: Reservation | null): Candidate => ({
    ...whoOf(request),
    inQueue: tagged,
    interestAt: tagged ? interestAt(request) : null,
    appointment: appointment
      ? { id: appointment.id, start: appointment.start }
      : null,
  });

  if (ahead.length === 0) {
    if (!tagged) return null;
    if (active.length > 0) return "appointment-passed";
    const calendars = snapshot.requestTypes.find(
      (type) => type.id === request.typeId,
    )?.calendarIds;
    // Booking one from the offer link is not built yet: until then it is not offered a slot it
    // cannot take (Pavel, 2026-12-13; ADR-002).
    return calendars?.includes(slot.calendarId) ? "no-appointment" : null;
  }
  const horizon = addPragueCalendar(snapshot.now, {
    months: HORIZON_MONTHS,
  }).getTime();
  const later = ahead.filter(
    (r) =>
      r.calendarId === slot.calendarId &&
      ms(r.start) > ms(slot.start) &&
      ms(r.start) <= horizon,
  );
  if (later.length === 0) return null;
  if (ahead.length > 1) return "series";
  return candidate(later[0] as Reservation);
}

/** The skips of a request that fits: the API would refuse the move, or the patient said no. */
function ruleOut(
  request: PatientRequest,
  freedBy: string[],
  optedOut: Set<string>,
): SkipReason | null {
  if (!request.inClinic) return "sister-clinic";
  if (UNPAID.has(request.paymentStatus ?? "")) return "payment";
  if (optedOut.has(request.patientId)) return "opted-out";
  if (freedBy.includes(request.patientId)) return "freed-it";
  return null;
}

/** Our first "jste v pořadí" message keeps the place; a clinic's own tag counts from creation. */
function interestAt(request: PatientRequest): string {
  const queued = request.messages
    .filter(isQueueMessage)
    .map((message) => message.createdAt)
    .sort((a, b) => ms(a) - ms(b));
  return queued[0] ?? request.createdAt;
}

/** The queue by time of interest, then the rest by latest appointment; ties stay stable. */
function byRank(a: Candidate, b: Candidate): number {
  if (a.inQueue !== b.inQueue) return a.inQueue ? -1 : 1;
  if (a.inQueue) return ms(a.interestAt ?? "") - ms(b.interestAt ?? "");
  return ms(b.appointment?.start ?? "") - ms(a.appointment?.start ?? "");
}

/** The request and its patient, as candidates and skips name them. */
type Who = { requestId: string; patientId: string; patientName: string };

const whoOf = (request: PatientRequest): Who => ({
  requestId: request.id,
  patientId: request.patientId,
  patientName: request.patientName,
});

const skip = (who: Who, reason: SkipReason): Skipped => ({
  requestId: who.requestId,
  patientId: who.patientId,
  patientName: who.patientName,
  reason,
});
