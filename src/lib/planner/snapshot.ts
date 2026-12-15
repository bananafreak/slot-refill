import type { ExtensionTags } from "../clinic-context.ts";

// What the planner sees of the clinic: a snapshot the Medevio adapter reads once per run. Plain
// data in domain words, no API shapes; every decision is made from it by pure functions.

/** One appointment of a request; cancelled ones keep their time and when they were cancelled. */
export type Reservation = {
  id: string;
  requestId: string;
  start: string;
  end: string;
  /** The primary calendar; additional calendars play no part (ADR-002). */
  calendarId: string;
  canceledAt: string | null;
  /** The clinic's internal note; a move by the extension leaves its mark here. */
  note: string | null;
};

/** A cancelled appointment within the window, with what the planner needs of its request. */
export type CancelledReservation = Reservation & {
  canceledAt: string;
  typeId: string;
  patientId: string;
};

/** A message in a request's thread; only the extension's own ones matter here. */
export type Message = {
  createdAt: string;
  senderType: "PATIENT" | "STAFF" | "SYSTEM";
  origin: "UI" | "PLATFORM" | "SMS" | "API" | null;
  text: string;
};

export type PatientRequest = {
  id: string;
  patientId: string;
  /** Shown to the clinic only (dry run, overview); never on a patient page. */
  patientName: string;
  typeId: string;
  createdAt: string;
  /** False for a sister clinic's request, readable but never writable here. */
  inClinic: boolean;
  /** The invoice's status, null without one; an unpaid one blocks a move. */
  paymentStatus: string | null;
  /** Done ("Vyřízeno"): a clinic-booked request is done at once; our message reopens it. */
  done: boolean;
  tagIds: string[];
  /** The request's appointments as read, cancelled ones included. */
  reservations: Reservation[];
  /** The thread, read only for tagged requests (their place in the queue). */
  messages: Message[];
};

/**
 * A bookable time in the live calendar (available-slots search): what tells a freed slot is still
 * free. A group event's open seat is not a slot we move into.
 */
export type OpenSlot = {
  calendarId: string;
  typeId: string;
  start: string;
  end: string;
  windowId: string | null;
  group: boolean;
};

export type RequestType = { id: string; calendarIds: string[] };

export type Snapshot = {
  now: Date;
  /** Cancelled appointments starting from now to the end of the window. */
  cancelled: CancelledReservation[];
  /** Requests that may be candidates: with an appointment ahead, tagged, or opted out. */
  requests: PatientRequest[];
  openSlots: OpenSlot[];
  requestTypes: RequestType[];
  tags: ExtensionTags;
};

/**
 * What starts a run: the sweep, or a cancelled reservation the webhook announced as a patient's own
 * cancellation or move (ADR-003), or that our move just freed. A move, the patient's or ours,
 * cancels the old reservation and books a new one (`previousReservationId`), so the old time is
 * always a cancelled reservation. An announcement may name more than the cancelled one; only a
 * cancelled one frees a slot. A patient's change of time names the request and the old start
 * (`changedFrom`): the webhook may name only the new reservation.
 */
export type Trigger =
  /** `nextWaveNow`: the live demo's "Poslat další vlnu", every offered slot's next wave is due. */
  | { kind: "sweep"; nextWaveNow?: boolean }
  | {
      kind: "announced";
      reservationIds: string[];
      changedFrom?: { requestId: string; start: string };
    };

export type RunConfig = {
  eligibleTypeIds: string[];
  /** Only cancellations after this moment count (ACTIVE_SINCE). */
  activeSince: Date;
  /** No slot starting sooner than this is offered (MIN_LEAD_HOURS). */
  minLeadHours: number;
  /** The stop switch (STOPPED): no offers and no moves. */
  stopped: boolean;
  /** Candidates per freed slot in one wave: more when the slot starts within `urgentHours`. */
  waves: { size: number; urgentSize: number; urgentHours: number };
};

/**
 * What a run or a patient's choice does in Medevio, in this order; the adapter carries each out
 * and decides nothing. An offer's message is built by the adapter, which holds the link secret.
 */
export type Step =
  | {
      kind: "send-offer";
      requestId: string;
      /** Medevio sends nothing for a repeated id, so a repeated run is harmless. */
      clientMessageId: string;
      /** The freed slot the offer names. */
      slotStart: string;
      /** The appointment it would bring forward; null for a tagged request without one. */
      appointmentStart: string | null;
    }
  | {
      kind: "move";
      requestId: string;
      /** The appointment being brought forward; the API answers 409 once it has moved. */
      reservationId: string;
      /** Must match the reservation's patient, or the API refuses. */
      patientId: string;
      slot: {
        start: string;
        end: string;
        calendarId: string;
        windowId: string | null;
      };
      /** The internal note the moved reservation carries (`moveNote`). */
      note: string;
    }
  | {
      kind: "send-message";
      requestId: string;
      clientMessageId: string;
      text: string;
    }
  | { kind: "add-tag"; requestId: string; tagId: string }
  | { kind: "remove-tag"; requestId: string; tagId: string }
  | { kind: "mark-done"; requestId: string };
