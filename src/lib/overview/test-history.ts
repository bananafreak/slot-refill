import {
  DECLINE_TEXT,
  JOIN_QUEUE_TEXT,
  moveNote,
  queueText,
} from "../planner/marks.ts";
import { offerText } from "../planner/offer-message.ts";
import type {
  CancelledReservation,
  Message,
  PatientRequest,
} from "../planner/snapshot.ts";
import {
  at,
  CALENDAR,
  cancelled,
  plusMinutes,
  request,
  TAGS,
} from "../planner/test-clinic.ts";
import type { Booking, History } from "./history.ts";

// The overview's scenarios in clinic words: who cancelled, who was offered what and when, who
// moved where. Times are Prague wall clock; December is UTC+1.

export const OVERVIEW_NOW = new Date(at("2026-12-14T12:00"));
export const PERIOD_START = new Date(at("2026-12-01T00:00"));

const ours = (createdAt: string, text: string): Message => ({
  createdAt,
  senderType: "STAFF",
  origin: "API",
  text,
});

/** Our offer of the slot starting at `slotStart`, sent at `sentAt`. */
export const offerAt = (slotStart: string, sentAt: string) =>
  ours(
    sentAt,
    offerText({ slotStart, appointmentStart: null, link: "https://x/n/t" }),
  );
export const declineAt = (sentAt: string) => ours(sentAt, DECLINE_TEXT);
export const lateAt = (slotStart: string, sentAt: string) =>
  ours(sentAt, queueText(slotStart));
export const joinQueueAt = (sentAt: string) => ours(sentAt, JOIN_QUEUE_TEXT);

/** A patient who cancelled the appointment at `start`. */
export function canceller(
  name: string,
  start: string,
  canceledAt: string,
): { request: PatientRequest; cancelled: CancelledReservation } {
  const req = request(name);
  const gone = cancelled(start, {
    requestId: req.id,
    patientId: req.patientId,
    canceledAt,
  });
  return { request: { ...req, reservations: [gone] }, cancelled: gone };
}

/**
 * A patient our move took from `from` to `to` at `movedAt`: the old appointment cancelled, the new
 * one carrying our note, and the booking the overview sees at `to`.
 */
export function mover(
  name: string,
  move: { from: string; to: string; movedAt: string; messages?: Message[] },
  options: { tags?: string[] } = {},
): {
  request: PatientRequest;
  cancelled: CancelledReservation;
  booking: Booking;
} {
  const req = request(name, {
    messages: move.messages ?? [],
    tags: options.tags,
  });
  const old = cancelled(move.from, {
    requestId: req.id,
    patientId: req.patientId,
    canceledAt: move.movedAt,
  });
  const note = moveNote(null, { from: move.from, offered: 1, late: 0 });
  const now = {
    id: `${req.id}-moved`,
    requestId: req.id,
    start: move.to,
    end: plusMinutes(move.to, 30),
    calendarId: CALENDAR,
    canceledAt: null,
    note,
  };
  return {
    request: { ...req, reservations: [old, now] },
    cancelled: old,
    booking: {
      calendarId: CALENDAR,
      start: move.to,
      end: plusMinutes(move.to, 30),
      createdAt: move.movedAt,
      note,
      requestId: req.id,
      patientName: name,
    },
  };
}

/** Someone the front desk booked at `start`, at `createdAt`. */
export const booked = (
  start: string,
  createdAt: string,
  patientName: string | null = null,
): Booking => ({
  calendarId: CALENDAR,
  start,
  end: plusMinutes(start, 30),
  createdAt,
  note: null,
  requestId: null,
  patientName,
});

export function history(parts: Partial<History> = {}): History {
  return {
    now: OVERVIEW_NOW,
    since: PERIOD_START,
    cancelled: [],
    requests: [],
    bookings: [],
    tags: TAGS,
    ...parts,
  };
}
