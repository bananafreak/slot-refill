import {
  isQueueMessageFor,
  newestMoveFrom,
  noteMarksMoveFrom,
} from "../planner/marks.ts";
import { isOfferOf } from "../planner/offer-message.ts";
import type {
  CancelledReservation,
  Message,
  PatientRequest,
} from "../planner/snapshot.ts";
import { placeAnswers } from "./answers.ts";
import type { Booking, History } from "./history.ts";
import { countNumbers, type Numbers } from "./numbers.ts";
import {
  type Draft,
  ms,
  type SlotResult,
  type SlotRow,
  type StepKind,
  stepAt as step,
} from "./trace.ts";

export type { SlotResult, SlotRow, StepKind, TraceStep } from "./trace.ts";

// The clinic overview (ticket 07), built from a history read on load (ADR-004): one row per freed
// slot with its steps, and the numbers on top. Pure; the page only renders what comes out.

export type Overview = {
  numbers: Numbers;
  slots: SlotRow[];
  /** The extension's last offer, answer or move; null when it has done nothing in the period. */
  lastActionAt: string | null;
};

/** Steps the extension took; a cancellation, a refill by others and an opt-out are not its own. */
const OURS: StepKind[] = ["offered", "declined", "late", "queued", "moved"];

const MINUTE = 60_000;

export function buildOverview(history: History): Overview {
  const byId = new Map(history.requests.map((r) => [r.id, r]));
  const drafts = freeings(history, byId).map((freed) =>
    draft(freed, history, byId),
  );
  const optedOut = placeAnswers(drafts, history);
  const slots = drafts
    .map(({ steps, isOffer: _, ...row }): SlotRow => {
      const ordered = steps
        .sort((a, b) => a.order - b.order)
        .map(({ step }) => step);
      return { ...row, steps: ordered };
    })
    .sort((a, b) => ms(b.freedAt) - ms(a.freedAt));
  const ourSteps = slots
    .flatMap((row) => row.steps)
    .filter((s) => OURS.includes(s.kind) && s.at)
    .map((s) => ms(s.at as string));
  return {
    numbers: countNumbers(slots, history, optedOut),
    slots,
    lastActionAt: ourSteps.length
      ? new Date(Math.max(...ourSteps)).toISOString()
      : null,
  };
}

/**
 * Cancellations from the period on that the extension took up: it offered the time after it was
 * freed, or our move freed it. Any other cancellation never entered (ADR-003). Each is its own row:
 * a time refilled and freed again is a second freeing.
 */
function freeings(
  history: History,
  byId: Map<string, PatientRequest>,
): CancelledReservation[] {
  return history.cancelled.filter(
    (freed) =>
      ms(freed.canceledAt) >= history.since.getTime() &&
      (movedAway(freed, byId) ||
        history.requests.some(
          (r) => earliest(r.messages, offerIn(freed, history)) !== undefined,
        )),
  );
}

/** Our move took this appointment away: another of its request's appointments marks it. */
const movedAway = (
  freed: CancelledReservation,
  byId: Map<string, PatientRequest>,
) =>
  byId
    .get(freed.requestId)
    ?.reservations.some(
      (r) => r.id !== freed.id && noteMarksMoveFrom(r.note, freed.start),
    ) ?? false;

/** Messages of this freeing: from it until the same time is freed again. */
function within(freed: CancelledReservation, history: History) {
  const from = ms(freed.canceledAt);
  const next = history.cancelled
    .filter(
      (other) =>
        other.calendarId === freed.calendarId &&
        ms(other.start) === ms(freed.start) &&
        ms(other.canceledAt) > from,
    )
    .map((other) => ms(other.canceledAt));
  const until = Math.min(Number.POSITIVE_INFINITY, ...next);
  return (m: Message) => ms(m.createdAt) >= from && ms(m.createdAt) < until;
}

const offerIn = (freed: CancelledReservation, history: History) => {
  const inFreeing = within(freed, history);
  return (m: Message) => isOfferOf(m, freed.start) && inFreeing(m);
};

function draft(
  freed: CancelledReservation,
  history: History,
  byId: Map<string, PatientRequest>,
): Draft {
  const { start, end, calendarId, canceledAt: freedAt } = freed;
  const away = movedAway(freed, byId);
  const freedBy = {
    kind: away ? ("move" as const) : ("cancel" as const),
    patient: byId.get(freed.requestId)?.patientName ?? null,
  };
  const steps: Draft["steps"] = [
    step({
      at: freedAt,
      kind: away ? "freed-by-move" : "cancelled",
      patient: freedBy.patient,
    }),
  ];

  const isOffer = offerIn(freed, history);
  const inFreeing = within(freed, history);
  const offered = new Set<string>();
  const late = new Set<string>();
  for (const request of history.requests) {
    const offer = earliest(request.messages, isOffer);
    if (offer) {
      offered.add(request.patientId);
      steps.push(
        step({
          at: offer.createdAt,
          kind: "offered",
          patient: request.patientName,
        }),
      );
    }
    const lateAccept = earliest(
      request.messages,
      (m) => isQueueMessageFor(m, start) && inFreeing(m),
    );
    if (lateAccept) {
      late.add(request.patientId);
      steps.push(
        step({
          at: lateAccept.createdAt,
          kind: "late",
          patient: request.patientName,
        }),
      );
    }
  }

  const result = resultOf(freed, history, byId);
  if (result.kind === "moved" || result.kind === "refilled") {
    steps.push(
      step({
        at: result.at,
        kind: result.kind,
        patient: result.patient,
        ...(result.kind === "moved" ? { from: result.from } : {}),
      }),
    );
  }
  return {
    calendarId,
    start,
    end,
    freedAt,
    freedBy,
    offered: offered.size,
    result,
    late: late.size,
    steps,
    isOffer,
  };
}

/** Who has the time now: the earliest booking made after it was freed. */
function resultOf(
  freed: CancelledReservation,
  history: History,
  byId: Map<string, PatientRequest>,
): SlotResult {
  const booking = history.bookings
    .filter(
      (b) =>
        b.calendarId === freed.calendarId &&
        ms(b.start) === ms(freed.start) &&
        ms(b.createdAt) >= ms(freed.canceledAt),
    )
    .sort((a, b) => ms(a.createdAt) - ms(b.createdAt))[0];
  if (!booking) {
    return ms(freed.start) > history.now.getTime()
      ? { kind: "open" }
      : { kind: "passed" };
  }
  const afterMinutes = Math.round(
    (ms(booking.createdAt) - ms(freed.canceledAt)) / MINUTE,
  );
  const move = ourMove(booking, byId);
  return move
    ? {
        kind: "moved",
        patient: booking.patientName,
        ...move,
        at: booking.createdAt,
        afterMinutes,
      }
    : {
        kind: "refilled",
        patient: booking.patientName,
        at: booking.createdAt,
        afterMinutes,
      };
}

/** Whose appointment our move brought here and from when, if this booking is ours. */
function ourMove(
  booking: Booking,
  byId: Map<string, PatientRequest>,
): { from: string; patientId: string } | null {
  const request = booking.requestId ? byId.get(booking.requestId) : undefined;
  if (!request) return null;
  // A patient moved twice carries both marks; the newest one says where this move came from.
  const left = request.reservations.filter((r) => r.canceledAt);
  const from = newestMoveFrom(
    booking.note,
    left.map((r) => r.start),
  );
  return from ? { from, patientId: request.patientId } : null;
}

/** The earliest message that matches. */
const earliest = (messages: Message[], match: (m: Message) => boolean) =>
  messages.filter(match).sort((a, b) => ms(a.createdAt) - ms(b.createdAt))[0];
