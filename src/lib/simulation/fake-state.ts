import { ms } from "../planner/offer-state.ts";

// The invented clinic the fake Medevio serves (ticket 12): its calendars, request types, blocks,
// patients, requests, appointments and threads, a simulated clock, and a log of every change for
// the report's timeline. What happens outside the extension (a patient cancels, the desk books a
// time) is done here directly, as Medevio's own apps would, and leaves the webhook Medevio sends.

export type FakeReservation = {
  id: string;
  requestId: string;
  calendarId: string;
  start: string;
  end: string;
  createdAt: string;
  canceledAt: string | null;
  note: string | null;
};

export type FakeRequest = {
  id: string;
  patientId: string;
  typeId: string;
  createdAt: string;
  doneAt: string | null;
  tagIds: string[];
  inClinic: boolean;
  paymentStatus: string | null;
};

export type FakeMessage = {
  id: string;
  requestId: string;
  createdAt: string;
  senderType: "PATIENT" | "STAFF" | "SYSTEM";
  origin: "UI" | "PLATFORM" | "SMS" | "API" | null;
  text: string;
  clientMessageId: string | null;
};

/** A patient; without the app, a phone or an e-mail on the account Medevio cannot deliver. */
export type FakePatient = {
  id: string;
  name: string;
  surname: string;
  reachable: boolean;
};

/** A change in the clinic, at the simulated time it happened. */
export type FakeEvent = { at: string } & (
  | {
      kind: "message";
      requestId: string;
      message: FakeMessage;
      delivered: boolean;
    }
  | { kind: "tags"; requestId: string; add: string[]; remove: string[] }
  | { kind: "resolve"; requestId: string }
  | {
      kind: "move";
      requestId: string;
      from: FakeReservation;
      to: FakeReservation;
      by: "clinic" | "patient";
    }
  | { kind: "refused"; requestId: string; code: string }
  | { kind: "cancel"; requestId: string; reservation: FakeReservation }
  | { kind: "book"; requestId: string; reservation: FakeReservation }
);

type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** The body Medevio posts to the clinic's webhook (shape seen 2026-12-13, ticket 08). */
export type WebhookBody = {
  event: string;
  clinicId: string;
  timestamp: string;
  data: {
    patientRequestId: string;
    reservationId: string;
    changeType: string;
    originalStart: string;
  };
};

export class FakeState {
  // First: the clinic's id below is drawn from it.
  private ids = 0;
  readonly clinic = {
    id: this.newId(),
    slug: "simulace",
    name: "Simulovaná ordinace",
  };
  calendars: { id: string; name: string; userId: null; deletedAt: null }[] = [];
  requestTypes: {
    id: string;
    name: string;
    reservationLength: number;
    calendarIds: string[];
  }[] = [];
  tags: { id: string; name: string }[] = [];
  blocks: { id: string; calendarId: string; start: string; end: string }[] = [];
  patients: FakePatient[] = [];
  requests: FakeRequest[] = [];
  reservations: FakeReservation[] = [];
  messages: FakeMessage[] = [];
  readonly log: FakeEvent[] = [];
  /** Webhooks fired and not yet taken by the simulation's clock. */
  webhooks: WebhookBody[] = [];

  private clock: { now(): Date };

  constructor(clock: { now(): Date }) {
    this.clock = clock;
  }

  now(): Date {
    return this.clock.now();
  }

  /** Ids are UUIDs, as Medevio's: the webhook and the offer link accept nothing else. */
  newId(): string {
    this.ids += 1;
    return `00000000-0000-4000-8000-${this.ids.toString(16).padStart(12, "0")}`;
  }

  record(event: Without<FakeEvent, "at">): void {
    this.log.push({ at: this.now().toISOString(), ...event } as FakeEvent);
  }

  request(id: string): FakeRequest {
    const request = this.requests.find((r) => r.id === id);
    if (!request) throw new Error(`Fake: no request ${id}`);
    return request;
  }

  patientOf(request: FakeRequest): FakePatient {
    const patient = this.patients.find((p) => p.id === request.patientId);
    if (!patient) throw new Error(`Fake: no patient ${request.patientId}`);
    return patient;
  }

  /** An active appointment in the calendar overlaps this time. */
  occupied(calendarId: string, start: string, end: string, except?: string) {
    return this.reservations.some(
      (r) =>
        r.id !== except &&
        !r.canceledAt &&
        r.calendarId === calendarId &&
        ms(r.start) < ms(end) &&
        ms(start) < ms(r.end),
    );
  }

  /** Books an appointment as the clinic does at the desk; the request is done at once. */
  book(requestId: string, calendarId: string, start: string): FakeReservation {
    const request = this.request(requestId);
    const type = this.requestTypes.find((t) => t.id === request.typeId);
    if (!type) throw new Error(`Fake: no type ${request.typeId}`);
    const end = new Date(
      ms(start) + type.reservationLength * 60_000,
    ).toISOString();
    if (this.occupied(calendarId, start, end))
      throw new Error(`Fake: ${start} is taken`);
    const reservation: FakeReservation = {
      id: this.newId(),
      requestId,
      calendarId,
      start,
      end,
      createdAt: this.now().toISOString(),
      canceledAt: null,
      note: null,
    };
    this.reservations.push(reservation);
    request.doneAt ??= this.now().toISOString();
    this.record({ kind: "book", requestId, reservation });
    return reservation;
  }

  /** The patient cancels in the app: the request reopens and the cancellation webhook fires. */
  cancelByPatient(reservationId: string): FakeReservation {
    const reservation = this.activeReservation(reservationId);
    reservation.canceledAt = this.now().toISOString();
    this.request(reservation.requestId).doneAt = null;
    this.record({
      kind: "cancel",
      requestId: reservation.requestId,
      reservation: { ...reservation },
    });
    this.fire(
      "PatientRequestReservationCanceled",
      "reservationCancelledByPatient",
      reservation,
      reservation,
    );
    return reservation;
  }

  /**
   * A move in one transaction: the old appointment cancelled, a new one under the same request.
   * The clinic's move (reschedule-by-clinic) fires the change webhook as `…ByDoctor` and leaves
   * the request as it was; the patient's own move in the app fires it as `…ByPatient` and, like
   * the patient's cancellation, reopens it (FAKE_ASSUMPTIONS).
   */
  moveReservation(
    old: FakeReservation,
    to: { start: string; end: string; calendarId: string; note: string | null },
    by: "clinic" | "patient",
  ): FakeReservation {
    old.canceledAt = this.now().toISOString();
    if (by === "patient") this.request(old.requestId).doneAt = null;
    const moved: FakeReservation = {
      ...old,
      id: this.newId(),
      ...to,
      createdAt: this.now().toISOString(),
      canceledAt: null,
    };
    this.reservations.push(moved);
    this.record({
      kind: "move",
      requestId: old.requestId,
      from: { ...old },
      to: { ...moved },
      by,
    });
    this.fire(
      "PatientRequestReservationChanged",
      by === "clinic"
        ? "reservationChangedByDoctor"
        : "reservationChangedByPatient",
      moved,
      old,
    );
    return moved;
  }

  storeMessage(
    request: FakeRequest,
    clientMessageId: string,
    text: string,
  ): FakeMessage {
    const message: FakeMessage = {
      id: this.newId(),
      requestId: request.id,
      createdAt: this.now().toISOString(),
      senderType: "STAFF",
      origin: "API",
      text,
      clientMessageId,
    };
    this.messages.push(message);
    this.record({
      kind: "message",
      requestId: request.id,
      message: { ...message },
      delivered: this.patientOf(request).reachable,
    });
    return message;
  }

  private activeReservation(id: string): FakeReservation {
    const reservation = this.reservations.find((r) => r.id === id);
    if (!reservation || reservation.canceledAt)
      throw new Error(`Fake: no active reservation ${id}`);
    return reservation;
  }

  private fire(
    event: string,
    changeType: string,
    reservation: FakeReservation,
    original: FakeReservation,
  ) {
    this.webhooks.push({
      event,
      clinicId: this.clinic.id,
      timestamp: this.now().toISOString(),
      data: {
        patientRequestId: reservation.requestId,
        reservationId: reservation.id,
        changeType,
        originalStart: original.start,
      },
    });
  }
}
