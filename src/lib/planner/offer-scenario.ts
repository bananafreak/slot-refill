import { offerText } from "./offer-message.ts";
import type { OfferLinkFacts } from "./offer-state.ts";
import type {
  Message,
  PatientRequest,
  Reservation,
  Snapshot,
} from "./snapshot.ts";
import {
  at,
  cancelled,
  openSlot,
  plusMinutes,
  request,
  snapshot,
  TAGS,
} from "./test-clinic.ts";

// The offer scenario both the page and the choices are tested on: Eva cancelled, Petr and Jana
// were offered her slot, and the clinic after Petr took it.

/** Eva cancelled Thursday 10:00; the offers went out this morning. */
export const SLOT = at("2026-12-17T10:00");
export const SENT = at("2026-12-14T08:30");
export const PETR_APPOINTMENT = at("2027-01-25T10:00");

export const offerTo = (slotStart: string, appointmentStart: string | null) =>
  ({
    createdAt: SENT,
    senderType: "STAFF",
    origin: "API",
    text: offerText({ slotStart, appointmentStart, link: "https://x/n/t" }),
  }) satisfies Message;

export function petr(
  options: Parameters<typeof request>[1] = {},
): PatientRequest {
  return request("Petr", {
    appointments: [PETR_APPOINTMENT],
    tags: [TAGS.offerSent],
    messages: [offerTo(SLOT, PETR_APPOINTMENT)],
    ...options,
  });
}

export function clinic(requests: PatientRequest[], free = true): Snapshot {
  return snapshot({
    cancelled: [cancelled(SLOT, { patientId: "patient-eva" })],
    openSlots: free ? [openSlot(SLOT)] : [],
    requests,
  });
}

export const linkOf = (
  req: PatientRequest,
  appointmentStart: string | null = PETR_APPOINTMENT,
): OfferLinkFacts => ({
  requestId: req.id,
  appointmentStart,
  sentAt: new Date(SENT),
  expired: false,
});

export const reservationAt = (req: PatientRequest, start: string) =>
  req.reservations.find((r) => r.start === start && !r.canceledAt);

/** The clinic after Petr's move: his old appointment cancelled, the slot his, no longer free. */
export function afterPetrMoved(): {
  moved: PatientRequest;
  state: (o: PatientRequest[]) => Snapshot;
} {
  const before = petr();
  const old = reservationAt(before, PETR_APPOINTMENT) as Reservation;
  const moved: PatientRequest = {
    ...before,
    tagIds: [],
    reservations: [
      { ...old, canceledAt: at("2026-12-14T09:00") },
      {
        ...old,
        id: "reservation-moved",
        start: SLOT,
        end: plusMinutes(SLOT, 30),
        note: "přesunuto z termínu 25. 1. 2027 10:00; nabídnuto 2, pozdě 0",
      },
    ],
  };
  return { moved, state: (others) => clinic([moved, ...others], false) };
}

export const JANA_APPOINTMENT = at("2027-01-18T10:00");
export const jana = (options: Parameters<typeof request>[1] = {}) =>
  request("Jana", {
    appointments: [JANA_APPOINTMENT],
    tags: [TAGS.offerSent],
    messages: [offerTo(SLOT, JANA_APPOINTMENT)],
    ...options,
  });

export const DECLINE =
  "Rozumíme, tento termín vám nedržíme. Další nabídky vám rádi pošleme.";
