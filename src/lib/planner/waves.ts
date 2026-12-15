import type { Candidate } from "./candidates.ts";
import type { FreedSlot } from "./freed-slots.ts";
import { lastOfferAt, lastWaveAt, patientsOffered } from "./offer-message.ts";
import type { RunConfig, Snapshot, Step } from "./snapshot.ts";

// Offers in waves (ticket 05): each freed slot is offered to its best-ranked candidates, a wave at
// a time. While the slot stays free, the next wave goes an hour after the last one, or after half
// the time then left to the slot if that is sooner; the last wave is read from our messages
// (ADR-004), so the sweep sends it. An offer is a message to one patient; the steps here say whom
// to send it to and what goes with it.

export type Wave = {
  /** How many candidates this slot's wave takes. */
  size: number;
  /** Patients offered this slot by earlier runs, read from our messages. */
  offeredBefore: string[];
  /** The candidates this run sends an offer for this slot. */
  sending: Candidate[];
};

const HOUR = 60 * 60_000;
/** An offer's link runs this long (offer-link.ts). */
const LINK_MS = 24 * HOUR;
/** No other offer this long after one without a reaction: its 24-hour link, then the 7-day pause. */
const PAUSE_MS = LINK_MS + 7 * 24 * HOUR;

export function planWaves<
  T extends { slot: FreedSlot; candidates: Candidate[] },
>(
  slots: T[],
  snapshot: Snapshot,
  config: RunConfig,
  options: { nextWaveNow?: boolean } = {},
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
  // Of those, the ones whose link still runs (not yet paused).
  const linkOpen = new Set(
    waiting
      .filter(
        (r) =>
          snapshot.now.getTime() - Date.parse(lastOfferAt(r) ?? "") < LINK_MS,
      )
      .map((r) => r.patientId),
  );
  const planned = slots.map((planning) => {
    const { slot, candidates } = planning;
    const size = waveSize(slot, snapshot.now, config);
    const offeredBefore = patientsOffered(snapshot, slot.start, slot.freedAt);
    const last = lastWaveAt(snapshot, slot.start, slot.freedAt);
    const nextWaveDue =
      last !== null &&
      (options.nextWaveNow === true ||
        snapshot.now.getTime() >= nextWaveAt(last, Date.parse(slot.start)));
    // A wave due takes a whole wave more; until then a first wave short of candidates fills up.
    const room = nextWaveDue ? size : Math.max(0, size - offeredBefore.length);
    // The stop switch: nothing new starts (spec: Stop switch).
    let sending = config.stopped
      ? []
      : candidates
          .filter(
            (candidate) =>
              !offeredBefore.includes(candidate.patientId) &&
              !withOpenOffer.has(candidate.patientId),
          )
          .slice(0, room);
    // A slot never offered leaves no trace in Medevio (ADR-004): no later run and no offer page
    // would see it again. When every candidate is held by an offer whose link still runs, the best
    // of them gets this one too; a second message beats a lost slot (Pavel, 2026-12-14). The
    // pause holds.
    if (!config.stopped && sending.length === 0 && offeredBefore.length === 0) {
      const held = candidates.find((c) => linkOpen.has(c.patientId));
      if (held) sending = [held];
    }
    for (const candidate of sending) {
      withOpenOffer.add(candidate.patientId);
      linkOpen.add(candidate.patientId);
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

/** An hour after the last wave, or half the time then left to the slot if that is sooner. */
function nextWaveAt(last: number, slotStart: number): number {
  return last + Math.min(HOUR, (slotStart - last) / 2);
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
