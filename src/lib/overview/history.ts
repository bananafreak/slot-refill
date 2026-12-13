import type { ExtensionTags } from "../clinic-context.ts";
import type {
  CancelledReservation,
  PatientRequest,
} from "../planner/snapshot.ts";

// What the overview reads of the clinic for one period: a snapshot of the past, as the planner's
// snapshot is of the present. Plain data in domain words; the trace is derived from it on every
// load, nothing is stored (ADR-004).

/**
 * An appointment in a cancelled time's calendar, active or cancelled since: who took the time
 * after it was freed, and when.
 */
export type Booking = {
  calendarId: string;
  start: string;
  end: string;
  createdAt: string;
  /** The clinic's internal note; our move leaves its mark here (`moveNote`). */
  note: string | null;
  requestId: string | null;
  /** Shown to the clinic only; null for an appointment without a request. */
  patientName: string | null;
};

export type History = {
  now: Date;
  /** The period's start: cancellations before it, or before the switch-on, are left out. */
  since: Date;
  /** Cancelled appointments of eligible types, with their start from `since` on. */
  cancelled: CancelledReservation[];
  /** The requests involved (cancelled, offered, moved, queued), with every appointment and thread. */
  requests: PatientRequest[];
  /** Appointments in the calendars of the cancelled times, any request type, cancelled ones too. */
  bookings: Booking[];
  tags: ExtensionTags;
};
