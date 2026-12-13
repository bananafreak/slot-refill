import { findCandidates } from "./candidates.ts";
import type { FreedSlot, NotFreed } from "./freed-slots.ts";
import { noteMarksMoveFrom } from "./marks.ts";
import type {
  Message,
  PatientRequest,
  Reservation,
  Snapshot,
} from "./snapshot.ts";

// Where an offer stands, read from a snapshot: what both the offer page (`viewOffer`) and a
// patient's choice (`planChoice`) check before anything is shown or done.

/** What the planner needs of the signed offer link; the adapter has checked its signature. */
export type OfferLinkFacts = {
  requestId: string;
  /** The appointment the offer was made for; null for a request that had none. */
  appointmentStart: string | null;
  sentAt: Date;
  expired: boolean;
};

export const ms = (iso: string) => Date.parse(iso);

/** The request's active appointment starting at `start`, if it still has one. */
export function activeAt(
  request: PatientRequest,
  start: string | null,
): Reservation | undefined {
  if (!start) return undefined;
  return request.reservations.find(
    (r) => !r.canceledAt && ms(r.start) === ms(start),
  );
}

/** The request is still a candidate for the slot, with this very appointment (or none). */
export function fits(
  slot: FreedSlot,
  request: PatientRequest,
  current: Reservation | undefined,
  snapshot: Snapshot,
): boolean {
  const { candidates } = findCandidates(slot, snapshot);
  return candidates.some(
    (c) =>
      c.requestId === request.id &&
      (c.appointment?.id ?? null) === (current?.id ?? null),
  );
}

/** The adapter puts the link's request in the snapshot; without it there is nothing to plan. */
export function requestOf(
  snapshot: Snapshot,
  link: OfferLinkFacts,
): PatientRequest {
  const request = snapshot.requests.find((r) => r.id === link.requestId);
  if (!request) throw new Error("the link's request is not in the snapshot");
  return request;
}

/** Our answer of this kind came after the link's offer went out. */
export const answered = (
  request: PatientRequest,
  link: OfferLinkFacts,
  isAnswer: (message: Message) => boolean,
) =>
  request.messages.some(
    (m) => isAnswer(m) && ms(m.createdAt) >= link.sentAt.getTime(),
  );

/** Someone else took this cancelled time, and it would have brought the appointment forward. */
export const takenEarlier = (
  slot: NotFreed,
  current: Reservation | undefined,
) =>
  slot.reason === "taken" &&
  (!current ||
    (slot.calendarId === current.calendarId &&
      ms(slot.start) < ms(current.start)));

/** Our move took the appointment that started at `from`: its note says so (`movedFromNote`). */
export const movedByUs = (request: PatientRequest, from: string) =>
  request.reservations.some(
    (r) => !r.canceledAt && noteMarksMoveFrom(r.note, from),
  );
