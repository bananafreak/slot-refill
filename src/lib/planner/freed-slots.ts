import { addPragueCalendar } from "../prague-time.ts";
import { noteMarksMoveFrom } from "./marks.ts";
import { patientsOffered } from "./offer-message.ts";
import type {
  CancelledReservation,
  OpenSlot,
  RunConfig,
  Snapshot,
  Trigger,
} from "./snapshot.ts";

// Freed slots: cancelled appointments whose time is still free in the live calendar and that a
// run may offer. Only an announced cancellation (a patient's own, by webhook) or a time our own
// move freed enters; the sweep keeps going with those and with times we already offered, but
// never starts an unknown cancellation, because the data cannot tell a patient's cancel from the
// clinic's (ADR-003).

/** Freed slots are offered within this many days ahead (spec: 60). */
export const WINDOW_DAYS = 60;
/** One run takes at most this many freed slots, nearest first (spec: 10). */
export const MAX_SLOTS_PER_RUN = 10;

export type FreedSlotSource = "announced" | "our-move" | "offered";

export type FreedSlot = {
  calendarId: string;
  typeId: string;
  start: string;
  end: string;
  /** The free slot's block, passed on to the move. */
  windowId: string | null;
  source: FreedSlotSource;
  /** The cancelled reservations at this time (one, unless the time was booked and freed again). */
  reservationIds: string[];
  /** When the time was last freed: offers before it belong to an earlier freeing. */
  freedAt: string;
  /** Patients whose cancellation freed it: never candidates for it. */
  freedByPatientIds: string[];
};

export type NotFreedReason =
  | "not-eligible"
  | "before-switch-on"
  | "within-lead-time"
  | "beyond-window"
  | "not-announced"
  | "taken"
  | "group-slot"
  | "next-run";

/** A cancelled time the run leaves, and why: the dry run and the overview show it. */
export type NotFreed = {
  start: string;
  end: string;
  calendarId: string;
  reservationIds: string[];
  reason: NotFreedReason;
};

export type FreedSlots = { freed: FreedSlot[]; notFreed: NotFreed[] };

const HOUR = 60 * 60_000;
const ms = (iso: string) => Date.parse(iso);

export function findFreedSlots(
  snapshot: Snapshot,
  trigger: Trigger,
  config: RunConfig,
): FreedSlots {
  const freed: FreedSlot[] = [];
  const notFreed: NotFreed[] = [];
  for (const group of byTime(snapshot.cancelled)) {
    const first = group[0] as CancelledReservation;
    const leave = (reason: NotFreedReason) =>
      notFreed.push({
        start: first.start,
        end: first.end,
        calendarId: first.calendarId,
        reservationIds: group.map((reservation) => reservation.id),
        reason,
      });
    const reason = ruleOut(first, snapshot.now, config);
    if (reason) {
      leave(reason);
      continue;
    }
    const counted = group.filter(
      (reservation) =>
        ms(reservation.canceledAt) > config.activeSince.getTime(),
    );
    if (counted.length === 0) {
      leave("before-switch-on");
      continue;
    }
    const source = sourceOf(counted, snapshot, trigger);
    if (!source) {
      leave("not-announced");
      continue;
    }
    const slot = openSlotAt(first, snapshot.openSlots);
    if (!slot) {
      leave("taken");
      continue;
    }
    if (slot.group) {
      leave("group-slot");
      continue;
    }
    freed.push({
      calendarId: first.calendarId,
      typeId: first.typeId,
      start: first.start,
      end: first.end,
      windowId: slot.windowId,
      source,
      reservationIds: group.map((reservation) => reservation.id),
      freedAt: latest(group).canceledAt,
      freedByPatientIds: [...new Set(group.map((r) => r.patientId))],
    });
  }

  freed.sort((a, b) => ms(a.start) - ms(b.start));
  notFreed.sort((a, b) => ms(a.start) - ms(b.start));
  return { freed, notFreed };
}

/**
 * The freed slots one run offers: the announced one always, since no later run can tell it was
 * announced (ADR-003), then the nearest up to the cap. The cap bounds what a run sends; the offer
 * page and "Beru" see every freed slot.
 */
export function takeForRun({ freed, notFreed }: FreedSlots): FreedSlots {
  const announcedFirst = [...freed].sort(
    (a, b) =>
      Number(b.source === "announced") - Number(a.source === "announced") ||
      ms(a.start) - ms(b.start),
  );
  const taken = announcedFirst.slice(0, MAX_SLOTS_PER_RUN);
  const later = announcedFirst.slice(MAX_SLOTS_PER_RUN).map(
    (slot): NotFreed => ({
      start: slot.start,
      end: slot.end,
      calendarId: slot.calendarId,
      reservationIds: slot.reservationIds,
      reason: "next-run",
    }),
  );
  return {
    freed: taken.sort((a, b) => ms(a.start) - ms(b.start)),
    notFreed: [...notFreed, ...later].sort((a, b) => ms(a.start) - ms(b.start)),
  };
}

/** Cancellations of one time in one calendar and type: one freed slot at most. */
function byTime(cancelled: CancelledReservation[]): CancelledReservation[][] {
  const groups = new Map<string, CancelledReservation[]>();
  for (const reservation of cancelled) {
    const key = [
      reservation.calendarId,
      reservation.typeId,
      ms(reservation.start),
    ].join("|");
    groups.set(key, [...(groups.get(key) ?? []), reservation]);
  }
  return [...groups.values()];
}

/** The rules a time fails whoever cancelled it. */
function ruleOut(
  reservation: CancelledReservation,
  now: Date,
  config: RunConfig,
): NotFreedReason | null {
  if (!config.eligibleTypeIds.includes(reservation.typeId))
    return "not-eligible";
  const start = ms(reservation.start);
  // Real hours, not wall clock: across a clock change "3 hours" stays three hours away.
  if (start < now.getTime() + config.minLeadHours * HOUR)
    return "within-lead-time";
  if (start > addPragueCalendar(now, { days: WINDOW_DAYS }).getTime())
    return "beyond-window";
  return null;
}

function sourceOf(
  cancelled: CancelledReservation[],
  snapshot: Snapshot,
  trigger: Trigger,
): FreedSlotSource | null {
  if (trigger.kind === "announced" && cancelled.some(isAnnounced(trigger))) {
    return "announced";
  }
  // The time's current freeing: an earlier one was booked again since, so its offers and moves
  // say nothing about who freed it now (the clinic may have).
  const current = latest(cancelled);
  const movedByUs = snapshot.requests
    .find((request) => request.id === current.requestId)
    ?.reservations.some(
      (other) =>
        !other.canceledAt && noteMarksMoveFrom(other.note, current.start),
    );
  if (movedByUs) return "our-move";
  return patientsOffered(snapshot, current.start, current.canceledAt).length > 0
    ? "offered"
    : null;
}

/** The webhook named this cancellation, by its id or as the old time of a patient's change. */
const isAnnounced =
  (trigger: Extract<Trigger, { kind: "announced" }>) =>
  (reservation: CancelledReservation) =>
    trigger.reservationIds.includes(reservation.id) ||
    (trigger.changedFrom?.requestId === reservation.requestId &&
      ms(trigger.changedFrom.start) === ms(reservation.start));

/** The cancellation of a time freed last. */
const latest = (group: CancelledReservation[]) =>
  group.reduce((a, b) => (ms(b.canceledAt) > ms(a.canceledAt) ? b : a));

/** The live calendar's free time at the cancelled start; a regular slot wins over a group seat. */
function openSlotAt(
  reservation: CancelledReservation,
  openSlots: OpenSlot[],
): OpenSlot | undefined {
  const matching = openSlots.filter(
    (slot) =>
      slot.calendarId === reservation.calendarId &&
      slot.typeId === reservation.typeId &&
      ms(slot.start) === ms(reservation.start),
  );
  return matching.find((slot) => !slot.group) ?? matching[0];
}
