import type { Candidate } from "./candidates.ts";
import type { FreedSlot } from "./freed-slots.ts";
import { lastOfferAt, patientsOffered } from "./offer-message.ts";
import type { RunConfig, Snapshot, Step } from "./snapshot.ts";

// Offers in waves (ticket 05): each freed slot is offered to its best-ranked candidates, a wave at
// a time. An offer is a message to one patient; the steps here say whom to send it to and what
// goes with it.

export type Wave = {
  /** How many candidates this slot's wave takes. */
  size: number;
  /** Patients offered this slot by earlier runs, read from our messages. */
  offeredBefore: string[];
  /** The candidates this run sends an offer for this slot. */
  sending: Candidate[];
};

const HOUR = 60 * 60_000;
/** No other offer this long after one without a reaction: its 24-hour link, then the 7-day pause. */
const PAUSE_MS = (24 + 7 * 24) * HOUR;

export function planWaves<
  T extends { slot: FreedSlot; candidates: Candidate[] },
>(
  slots: T[],
  snapshot: Snapshot,
  config: RunConfig,
): { slots: (T & { wave: Wave })[]; steps: Step[] } {
  const steps: Step[] = [];
  const done = new Set(
    snapshot.requests.filter((r) => r.done).map((r) => r.id),
  );
  // No new offer while the last one waits for a reaction: open while its link is valid (24 hours),
  // then the 7-day pause. Any reaction removes the tag and ends both (spec: stories 21, 22, 26).
  // A patient this run already sends an offer joins them.
  const waiting = snapshot.requests.filter((r) => {
    const sentAt = r.tagIds.includes(snapshot.tags.offerSent) && lastOfferAt(r);
    return sentAt && snapshot.now.getTime() - Date.parse(sentAt) < PAUSE_MS;
  });
  const withOpenOffer = new Set(waiting.map((r) => r.patientId));
  const planned = slots.map((planning) => {
    const { slot, candidates } = planning;
    const size = waveSize(slot, snapshot.now, config);
    const offeredBefore = patientsOffered(snapshot, slot.start, slot.freedAt);
    const room = Math.max(0, size - offeredBefore.length);
    // The stop switch: nothing new starts (spec: Stop switch).
    const sending = config.stopped
      ? []
      : candidates
          .filter(
            (candidate) =>
              !offeredBefore.includes(candidate.patientId) &&
              !withOpenOffer.has(candidate.patientId),
          )
          .slice(0, room);
    for (const candidate of sending) {
      withOpenOffer.add(candidate.patientId);
      steps.push(
        {
          kind: "send-offer",
          requestId: candidate.requestId,
          clientMessageId: offerMessageId(slot),
          slotStart: slot.start,
          appointmentStart: candidate.appointment?.start ?? null,
        },
        {
          kind: "add-tag",
          requestId: candidate.requestId,
          tagId: snapshot.tags.offerSent,
        },
      );
      // Our message reopened it; the clinic's list stays clean (spec: Done requests, interim).
      if (done.has(candidate.requestId)) {
        steps.push({ kind: "mark-done", requestId: candidate.requestId });
      }
    }
    return { ...planning, wave: { size, offeredBefore, sending } };
  });
  return { slots: planned, steps };
}

/** Real hours to the slot decide: across a clock change 48 hours stay 48 hours. */
function waveSize(slot: FreedSlot, now: Date, config: RunConfig): number {
  const { size, urgentSize, urgentHours } = config.waves;
  return Date.parse(slot.start) - now.getTime() <= urgentHours * HOUR
    ? urgentSize
    : size;
}

/** Unique within the request (Medevio's rule) and the same on every run that offers this slot. */
const offerMessageId = (slot: FreedSlot) =>
  `offer:${slot.calendarId}:${new Date(slot.start).toISOString()}`;
