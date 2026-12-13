import type { planRun } from "./run.ts";
import type {
  CancelledReservation,
  Message,
  OpenSlot,
  PatientRequest,
  RunConfig,
  Snapshot,
  Trigger,
} from "./snapshot.ts";

// Scenarios in clinic words: a calendar, a request type, a patient with an appointment on a date,
// a tag, a message at a time. Times are Prague wall clock; December is UTC+1.

export const at = (local: string) =>
  new Date(`${local}:00+01:00`).toISOString();

export const NOW = new Date(at("2026-12-14T09:00")); // Monday morning
export const CALENDAR = "calendar-dr-novak";
export const OTHER_CALENDAR = "calendar-dr-svoboda";
export const EXAM = "type-exam"; // eligible
export const OTHER_EXAM = "type-other-exam"; // eligible, another length
export const BLOOD_TEST = "type-blood-test"; // not eligible
export const TAGS = {
  interest: "tag-interest",
  optOut: "tag-opt-out",
  offerSent: "tag-offer-sent",
};

export const CONFIG: RunConfig = {
  eligibleTypeIds: [EXAM, OTHER_EXAM],
  activeSince: new Date(at("2026-12-01T00:00")),
  minLeadHours: 3,
  stopped: false,
  waves: { size: 3, urgentSize: 5, urgentHours: 48 },
};

export const plusMinutes = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

let ids = 0;
export const nextId = (prefix: string) => `${prefix}-${++ids}`;

export type CancelOptions = {
  id?: string;
  patientId?: string;
  calendarId?: string;
  typeId?: string;
  canceledAt?: string;
  requestId?: string;
};

/** The appointment a patient cancelled, starting at `start`. */
export function cancelled(
  start: string,
  options: CancelOptions = {},
): CancelledReservation {
  return {
    id: options.id ?? nextId("cancelled"),
    requestId: options.requestId ?? nextId("request-of-canceller"),
    start,
    end: plusMinutes(start, 30),
    calendarId: options.calendarId ?? CALENDAR,
    canceledAt: options.canceledAt ?? at("2026-12-14T08:00"),
    note: null,
    typeId: options.typeId ?? EXAM,
    patientId: options.patientId ?? "patient-eva",
  };
}

/** The live calendar still has this time free. */
export function openSlot(
  start: string,
  options: Partial<OpenSlot> = {},
): OpenSlot {
  return {
    calendarId: CALENDAR,
    typeId: EXAM,
    start,
    end: plusMinutes(start, 30),
    windowId: "window-1",
    group: false,
    ...options,
  };
}

export type RequestOptions = {
  id?: string;
  patientId?: string;
  typeId?: string;
  /** Active appointments; `[start, calendarId]` for another calendar. */
  appointments?: (string | [string, string])[];
  cancelledAppointments?: string[];
  tags?: string[];
  createdAt?: string;
  inClinic?: boolean;
  paymentStatus?: string;
  done?: boolean;
  messages?: Message[];
  notes?: (string | null)[];
};

/** A patient's request: `name` is the patient, so two requests of one patient share it. */
export function request(
  name: string,
  options: RequestOptions = {},
): PatientRequest {
  const id = options.id ?? nextId(`request-${name}`);
  const active = (options.appointments ?? []).map((appointment, index) => {
    const [start, calendarId] =
      typeof appointment === "string" ? [appointment, CALENDAR] : appointment;
    return {
      id: nextId("reservation"),
      requestId: id,
      start,
      end: plusMinutes(start, 30),
      calendarId,
      canceledAt: null,
      note: options.notes?.[index] ?? null,
    };
  });
  const gone = (options.cancelledAppointments ?? []).map((start) => ({
    id: nextId("reservation"),
    requestId: id,
    start,
    end: plusMinutes(start, 30),
    calendarId: CALENDAR,
    canceledAt: at("2026-12-10T12:00"),
    note: null,
  }));
  return {
    id,
    patientId: options.patientId ?? `patient-${name}`,
    patientName: name,
    typeId: options.typeId ?? EXAM,
    createdAt: options.createdAt ?? at("2026-11-01T10:00"),
    inClinic: options.inClinic ?? true,
    paymentStatus: options.paymentStatus ?? null,
    done: options.done ?? false,
    tagIds: options.tags ?? [],
    reservations: [...active, ...gone],
    messages: options.messages ?? [],
  };
}

export function snapshot(parts: Partial<Snapshot> = {}): Snapshot {
  return {
    now: NOW,
    cancelled: [],
    requests: [],
    openSlots: [],
    requestTypes: [
      { id: EXAM, calendarIds: [CALENDAR, OTHER_CALENDAR] },
      { id: OTHER_EXAM, calendarIds: [CALENDAR] },
      { id: BLOOD_TEST, calendarIds: [CALENDAR] },
    ],
    tags: TAGS,
    ...parts,
  };
}

export const announced = (reservation: { id: string }): Trigger => ({
  kind: "announced",
  reservationIds: [reservation.id],
});

/** Patient names of the candidates in rank order, per freed slot. */
export const ranking = (plan: ReturnType<typeof planRun>) =>
  plan.freedSlots.map((freed) =>
    freed.candidates.map((candidate) => candidate.patientName),
  );
