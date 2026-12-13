import { optedOutPatients } from "./candidates.ts";
import { findFreedSlots } from "./freed-slots.ts";
import { isDeclineMessage, isQueueMessage } from "./marks.ts";
import { patientsOffered } from "./offer-message.ts";
import {
  activeAt,
  answered,
  fits,
  movedByUs,
  ms,
  type OfferLinkFacts,
  requestOf,
  takenEarlier,
} from "./offer-state.ts";
import type { RunConfig, Snapshot } from "./snapshot.ts";

// The offer page (ticket 06): the patient's current appointment and every freed slot that fits
// right now, or where the offer ended. Read on each load; nothing here writes.

/** What the offer page shows; no names, no health data (spec: Patient links). */
export type OfferView =
  /** "Hotovo": our move took the link's appointment (a second tab, a forwarded link). */
  | { kind: "settled" }
  /** The appointment was moved or cancelled another way: the offer no longer holds. */
  | { kind: "gone" }
  | { kind: "declined" | "opted-out"; appointmentStart: string | null }
  | {
      kind: "expired";
      appointmentStart: string | null;
      /** In the queue: "Chci být v pořadí" gives nothing more. */
      queued: boolean;
    }
  | {
      kind: "open";
      appointmentStart: string | null;
      /** Every freed slot that fits now, nearest first, and offered ones someone else took. */
      slots: { start: string; end: string; taken: boolean }[];
      /** A late Beru, or "Chci být v pořadí", put the patient in the queue. */
      queued: boolean;
      /**
       * "Chci být v pořadí": nothing free is left for the patient and they are not in the queue
       * yet. Any time, not only on an expired link: missing a slot never costs the place.
       */
      joinQueue: boolean;
    };

export function viewOffer(
  snapshot: Snapshot,
  link: OfferLinkFacts,
  config: RunConfig,
): OfferView {
  const request = requestOf(snapshot, link);
  const current = activeAt(request, link.appointmentStart);
  if (link.appointmentStart && !current) {
    return {
      kind: movedByUs(request, link.appointmentStart) ? "settled" : "gone",
    };
  }
  const appointmentStart = link.appointmentStart;
  if (optedOutPatients(snapshot).has(request.patientId))
    return { kind: "opted-out", appointmentStart };
  if (answered(request, link, isDeclineMessage)) {
    return { kind: "declined", appointmentStart };
  }
  if (link.expired) {
    const queued = request.tagIds.includes(snapshot.tags.interest);
    return { kind: "expired", appointmentStart, queued };
  }

  const { freed, notFreed } = findFreedSlots(
    snapshot,
    { kind: "sweep" },
    config,
  );
  const free = freed
    .filter((slot) => fits(slot, request, current, snapshot))
    .map((slot) => ({ start: slot.start, end: slot.end, taken: false }));
  const taken = notFreed
    .filter(
      (slot) =>
        takenEarlier(slot, current) &&
        patientsOffered(snapshot, slot.start).includes(request.patientId),
    )
    .map((slot) => ({ start: slot.start, end: slot.end, taken: true }));
  const queued = answered(request, link, isQueueMessage);
  return {
    kind: "open",
    appointmentStart,
    slots: [...free, ...taken].sort((a, b) => ms(a.start) - ms(b.start)),
    queued,
    // A request without an appointment gets nothing from the queue (ADR-002).
    joinQueue: appointmentStart !== null && free.length === 0 && !queued,
  };
}
