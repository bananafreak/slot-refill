import { type FreedSlot, findFreedSlots } from "./freed-slots.ts";
import {
  DECLINE_TEXT,
  isDeclineMessage,
  isQueueMessage,
  isQueueMessageFor,
  JOIN_QUEUE_TEXT,
  moveNote,
  queueText,
} from "./marks.ts";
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
import type {
  PatientRequest,
  Reservation,
  RunConfig,
  Snapshot,
  Step,
} from "./snapshot.ts";

// A patient's choice on the offer page (ticket 06): Beru, Nechci or Neposílat, planned from a fresh
// snapshot, so every move re-checks the slot, the reservation and the request first. Steps run the
// move first, then the tags, then our message; planned again after a lost answer, only what is
// missing comes back.

export type Choice =
  | { kind: "accept"; slotStart: string }
  | { kind: "decline" }
  | { kind: "opt-out" }
  /** "Chci být v pořadí" on an expired link (spec: story 41). */
  | { kind: "join-queue" };

export type ChoiceOutcome =
  /** Our move took the link's appointment earlier: the page says only "Hotovo". */
  | "settled"
  /** The link's appointment was moved or cancelled another way: nothing to do. */
  | "gone"
  /** The appointment moved to the slot. */
  | "moved"
  /** The slot was taken: a late acceptance, in the queue. */
  | "queued"
  /** The slot is neither free for this patient nor taken: nothing changes. */
  | "unavailable"
  /** The stop switch is on: no move, the appointment stays. */
  | "stopped"
  /** The link is over 24 hours old: no move, the appointment stays. */
  | "expired"
  /** Nechci: this offer is over, future ones still come. */
  | "declined"
  /** Neposílat: no more offers. */
  | "opted-out";

export type ChoicePlan = {
  outcome: ChoiceOutcome;
  steps: Step[];
  /** The appointment our move frees, or freed: the run for its slot starts (ADR-003). */
  freedReservationId?: string;
};

export function planChoice(
  snapshot: Snapshot,
  link: OfferLinkFacts,
  choice: Choice,
  config: RunConfig,
): ChoicePlan {
  const request = requestOf(snapshot, link);
  const current = activeAt(request, link.appointmentStart);
  if (link.appointmentStart && !current) {
    return afterwards(snapshot, request, link.appointmentStart);
  }
  const { interest, offerSent, optOut } = snapshot.tags;
  if (choice.kind === "opt-out") {
    return {
      outcome: "opted-out",
      steps: [
        ...addTag(request, optOut),
        ...removeTags(request, [interest, offerSent]),
      ],
    };
  }
  if (choice.kind === "join-queue") {
    // A request without an appointment is offered nothing yet (ADR-002), so the queue gives it
    // nothing either.
    if (!current) return { outcome: "unavailable", steps: [] };
    const queued = answered(request, link, isQueueMessage);
    return {
      outcome: "queued",
      steps: [
        ...addTag(request, interest),
        ...removeTags(request, [offerSent]),
        ...(queued
          ? []
          : message(
              request,
              `queue:${link.sentAt.toISOString()}`,
              JOIN_QUEUE_TEXT,
            )),
      ],
    };
  }
  if (link.expired) return { outcome: "expired", steps: [] };
  if (choice.kind === "decline") {
    const confirmed = answered(request, link, isDeclineMessage);
    return {
      outcome: "declined",
      steps: [
        ...removeTags(request, [offerSent]),
        ...(confirmed
          ? []
          : message(
              request,
              `decline:${link.sentAt.toISOString()}`,
              DECLINE_TEXT,
            )),
      ],
    };
  }
  // The stop switch: nothing moves (spec: Stop switch).
  if (config.stopped) return { outcome: "stopped", steps: [] };
  // A request without an appointment is offered nothing (ADR-002).
  if (!current) return { outcome: "unavailable", steps: [] };
  return accept(snapshot, request, current, choice.slotStart, config);
}

function accept(
  snapshot: Snapshot,
  request: PatientRequest,
  current: Reservation,
  slotStart: string,
  config: RunConfig,
): ChoicePlan {
  const { freed, notFreed } = findFreedSlots(
    snapshot,
    { kind: "sweep" },
    config,
  );
  const atStart = (s: { start: string; calendarId: string }) =>
    ms(s.start) === ms(slotStart) && s.calendarId === current.calendarId;
  const slot = freed.find(atStart);
  if (slot && fits(slot, request, current, snapshot)) {
    return {
      outcome: "moved",
      steps: [
        move(snapshot, request, current, slot),
        ...removeTags(request, [
          snapshot.tags.interest,
          snapshot.tags.offerSent,
        ]),
      ],
      freedReservationId: current.id,
    };
  }
  const offered = patientsOffered(snapshot, slotStart).includes(
    request.patientId,
  );
  if (offered && notFreed.some((s) => atStart(s) && takenEarlier(s, current))) {
    return { outcome: "queued", steps: queue(snapshot, request, slotStart) };
  }
  return { outcome: "unavailable", steps: [] };
}

/**
 * The link's appointment is no longer active. After our move it is settled, and a move whose
 * answer got lost leaves the tags a move removes; an appointment the patient or the clinic moved
 * or cancelled themselves is gone, and nothing is done.
 */
function afterwards(
  snapshot: Snapshot,
  request: PatientRequest,
  from: string,
): ChoicePlan {
  if (!movedByUs(request, from)) return { outcome: "gone", steps: [] };
  const old = request.reservations.find(
    (r) => r.canceledAt && ms(r.start) === ms(from),
  );
  return {
    outcome: "settled",
    steps: removeTags(request, [
      snapshot.tags.interest,
      snapshot.tags.offerSent,
    ]),
    freedReservationId: old?.id,
  };
}

function move(
  snapshot: Snapshot,
  request: PatientRequest,
  current: Reservation,
  slot: FreedSlot,
): Step {
  const late = snapshot.requests.filter((r) =>
    r.messages.some((m) => isQueueMessageFor(m, slot.start)),
  );
  return {
    kind: "move",
    requestId: request.id,
    reservationId: current.id,
    patientId: request.patientId,
    slot: {
      start: slot.start,
      end: slot.end,
      calendarId: slot.calendarId,
      windowId: slot.windowId,
    },
    note: moveNote(current.note, {
      from: current.start,
      offered: patientsOffered(snapshot, slot.start).length,
      late: late.length,
    }),
  };
}

/** A late acceptance: the interest tag, no open offer, then "jste v pořadí" naming the slot. */
function queue(
  snapshot: Snapshot,
  request: PatientRequest,
  slotStart: string,
): Step[] {
  const steps: Step[] = [
    ...addTag(request, snapshot.tags.interest),
    ...removeTags(request, [snapshot.tags.offerSent]),
  ];
  if (!request.messages.some((m) => isQueueMessageFor(m, slotStart))) {
    steps.push(...message(request, `late:${slotStart}`, queueText(slotStart)));
  }
  return steps;
}

/** Our message, and a request that was done marked done again (spec: Done requests). */
const message = (
  request: PatientRequest,
  clientMessageId: string,
  text: string,
): Step[] => [
  { kind: "send-message", requestId: request.id, clientMessageId, text },
  ...(request.done
    ? [{ kind: "mark-done", requestId: request.id } as const]
    : []),
];

const addTag = (request: PatientRequest, tagId: string): Step[] =>
  request.tagIds.includes(tagId)
    ? []
    : [{ kind: "add-tag", requestId: request.id, tagId }];

const removeTags = (request: PatientRequest, tagIds: string[]): Step[] =>
  tagIds
    .filter((tagId) => request.tagIds.includes(tagId))
    .map((tagId) => ({ kind: "remove-tag", requestId: request.id, tagId }));
