import type { Booking, History } from "../overview/history.ts";
import { buildOverview, type SlotRow } from "../overview/overview.ts";
import {
  isDeclineMessage,
  isQueueMessage,
  noteMarksMoveFrom,
} from "../planner/marks.ts";
import { isOffer } from "../planner/offer-message.ts";
import type { Message, PatientRequest } from "../planner/snapshot.ts";

// The live demo (ticket 10): the three panes of the product case's simulation, built from the same
// history the overview reads, so the demo has no logic of its own. Pure.

export type CalendarEntry = {
  start: string;
  /** An appointment, one our move brought here, or a freed time still free. */
  kind: "booked" | "moved-here" | "freed";
  patient: string | null;
  /** Patients offered a freed time; 0 otherwise. */
  offered: number;
  /** A seeded test patient's appointment: the demo may cancel it on their behalf. */
  cancellable: boolean;
  /** The request type; a freed slot goes only to candidates of its own type. */
  typeId: string | null;
  /** Of an eligible type: the extension offers this time when it frees. */
  offerable: boolean;
};

/** A cancelled appointment ahead, as the calendar search returns it. */
export type CancelledAhead = {
  start: string;
  calendarId: string;
  typeId: string;
};

/** An appointment ahead; `patientId` decides whether the demo may cancel it. */
export type Appointment = Booking & {
  patientId?: string | null;
  typeId?: string | null;
};

/**
 * Where an offer stands, read from Medevio as the overview reads it: still to answer, or what the
 * patient did. `changed`: their appointment went another way (their own change, the front desk).
 */
export type OfferState =
  | "waiting"
  | "moved"
  | "changed"
  | "queued"
  | "declined"
  | "opted-out";

/** The page behind an offer link still valid: the patient pane opens it as the patient would. */
export type LiveOffer = {
  patient: string;
  path: string;
  sentAt: string;
  state: OfferState;
  /** Why this patient: a request of the freed slot's type with a later appointment, this one. */
  typeId: string;
  /** The patient's appointment now: the later one offered against, or the new one after a move. */
  appointment: string | null;
};

/** Decided offers after the waiting ones, in this order. */
const DECIDED: OfferState[] = [
  "moved",
  "changed",
  "queued",
  "declined",
  "opted-out",
];

export type Demo = {
  calendar: CalendarEntry[];
  /** The overview's rows: the run's steps per freed slot, newest freeing first. */
  rows: SlotRow[];
  offers: LiveOffer[];
};

/** An offer link lives 24 hours (offer-link.ts). */
const LINK_MS = 24 * 60 * 60_000;
const LINK_PATH = /\/nabidka\/[A-Za-z0-9._-]+/;

const ms = (iso: string) => Date.parse(iso);

/**
 * `appointments`: the eligible types' appointments ahead in the clinic calendar, active only;
 * `seededPatientIds`: the test patients whose appointments the demo may cancel.
 */
export function buildDemo(
  history: History,
  appointments: Appointment[],
  seededPatientIds: string[] = [],
  eligibleTypeIds: string[] = [],
  cancelledAhead: CancelledAhead[] = [],
): Demo {
  const { slots: rows } = buildOverview(history);
  const seeded = new Set(seededPatientIds);
  const eligible = new Set(eligibleTypeIds);
  return {
    calendar: calendar(
      appointments,
      rows,
      history,
      seeded,
      eligible,
      cancelledAhead,
    ),
    rows,
    offers: liveOffers(history, history.now),
  };
}

function calendar(
  appointments: Appointment[],
  rows: SlotRow[],
  history: History,
  seeded: Set<string>,
  eligible: Set<string>,
  cancelledAhead: CancelledAhead[],
): CalendarEntry[] {
  const now = history.now;
  type At = { calendarId: string; start: string };
  const sameTime = (a: At, b: At) =>
    a.calendarId === b.calendarId && ms(a.start) === ms(b.start);
  const booked = appointments
    .filter((b) => ms(b.start) >= now.getTime())
    .map((b): CalendarEntry => {
      const moved = rows.some(
        (row) => sameTime(row, b) && row.result.kind === "moved",
      );
      return {
        start: b.start,
        kind: moved ? "moved-here" : "booked",
        patient: b.patientName,
        offered: 0,
        cancellable: b.patientId ? seeded.has(b.patientId) : false,
        typeId: b.typeId ?? null,
        offerable: b.typeId ? eligible.has(b.typeId) : false,
      };
    });
  const freed = rows
    .filter((row) => row.result.kind === "open")
    .map(
      (row): CalendarEntry => ({
        start: row.start,
        kind: "freed",
        patient: null,
        offered: row.offered,
        cancellable: false,
        typeId: history.cancelled.find((c) => sameTime(row, c))?.typeId ?? null,
        offerable: true,
      }),
    );
  // A type never offered: its cancelled time stays free, and nobody hears of it.
  const neverOffered = cancelledAhead
    .filter(
      (c) =>
        !eligible.has(c.typeId) &&
        ms(c.start) >= now.getTime() &&
        !appointments.some((b) => sameTime(c, b)),
    )
    .map(
      (c): CalendarEntry => ({
        start: c.start,
        kind: "freed",
        patient: null,
        offered: 0,
        cancellable: false,
        typeId: c.typeId,
        offerable: false,
      }),
    );
  return [...booked, ...freed, ...neverOffered].sort(
    (a, b) => ms(a.start) - ms(b.start),
  );
}

/** Each request's newest offer whose link is still valid, newest first. */
function liveOffers(history: History, now: Date): LiveOffer[] {
  const offers: LiveOffer[] = [];
  for (const request of history.requests) {
    const newest = request.messages
      .filter(isOffer)
      .sort((a, b) => ms(b.createdAt) - ms(a.createdAt))[0];
    if (!newest || now.getTime() - ms(newest.createdAt) >= LINK_MS) continue;
    const path = newest.text.match(LINK_PATH)?.[0];
    if (!path) continue;
    offers.push({
      patient: request.patientName,
      path,
      sentAt: newest.createdAt,
      state: stateOf(request, newest.createdAt, history),
      typeId: request.typeId,
      appointment:
        request.reservations
          .filter((r) => !r.canceledAt)
          .sort((a, b) => ms(a.start) - ms(b.start))[0]?.start ?? null,
    });
  }
  const rank = (o: LiveOffer) =>
    o.state === "waiting" ? -1 : DECIDED.indexOf(o.state);
  return offers.sort(
    (a, b) => rank(a) - rank(b) || ms(b.sentAt) - ms(a.sentAt),
  );
}

function stateOf(
  request: PatientRequest,
  sentAt: string,
  history: History,
): OfferState {
  const after = (iso: string | null) => iso !== null && ms(iso) >= ms(sentAt);
  const left = request.reservations.filter((r) => after(r.canceledAt));
  if (left.length > 0) {
    const ours = left.some((old) =>
      request.reservations.some(
        (r) => !r.canceledAt && noteMarksMoveFrom(r.note, old.start),
      ),
    );
    return ours ? "moved" : "changed";
  }
  if (request.tagIds.includes(history.tags.optOut)) return "opted-out";
  const answered = (match: (m: Message) => boolean) =>
    request.messages.some((m) => match(m) && after(m.createdAt));
  if (answered(isDeclineMessage)) return "declined";
  if (answered(isQueueMessage)) return "queued";
  return "waiting";
}
