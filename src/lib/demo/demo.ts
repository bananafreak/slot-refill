import type { Booking, History } from "../overview/history.ts";
import { buildOverview, type SlotRow } from "../overview/overview.ts";
import { isOffer } from "../planner/offer-message.ts";

// The live demo (ticket 10): the three panes of the product case's simulation, built from the same
// history the overview reads, so the demo has no logic of its own. Pure.

export type CalendarEntry = {
  start: string;
  /** An appointment, one our move brought here, or a freed time still free. */
  kind: "booked" | "moved-here" | "freed";
  patient: string | null;
  /** Patients offered a freed time; 0 otherwise. */
  offered: number;
};

/** The page behind an offer link still valid: the patient pane opens it as the patient would. */
export type LiveOffer = { patient: string; path: string; sentAt: string };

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
 * `appointments`: the eligible types' appointments ahead in the clinic calendar, active only.
 */
export function buildDemo(history: History, appointments: Booking[]): Demo {
  const { slots: rows } = buildOverview(history);
  return {
    calendar: calendar(appointments, rows, history.now),
    rows,
    offers: liveOffers(history, history.now),
  };
}

function calendar(
  appointments: Booking[],
  rows: SlotRow[],
  now: Date,
): CalendarEntry[] {
  const sameTime = (row: SlotRow, b: { calendarId: string; start: string }) =>
    row.calendarId === b.calendarId && ms(row.start) === ms(b.start);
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
      }),
    );
  return [...booked, ...freed].sort((a, b) => ms(a.start) - ms(b.start));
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
    });
  }
  return offers.sort((a, b) => ms(b.sentAt) - ms(a.sentAt));
}
