import { EXTENSION_TAG_NAMES, type ExtensionTags } from "../clinic-context.ts";
import { parsePragueTime } from "../prague-time.ts";
import { FakeState } from "./fake-state.ts";

// The invented clinic every scenario starts from (ticket 12): one calendar open on weekday
// mornings, two eligible request types of different lengths and one that is never offered, the
// extension's three tags.
// Invented names only; nothing here comes from a real clinic.

/** Prague wall clock to an instant: "2027-01-04T08:30". */
export function prague(local: string): string {
  const instant = parsePragueTime(local);
  if (!instant) throw new Error(`Not a Prague time: ${local}`);
  return instant.toISOString();
}

/** The simulation's first morning: a Monday in January, Prague winter time. */
export const SIM_START = "2027-01-04T07:00";
const OPEN_WEEKS = 10;

export type InventedClinic = {
  state: FakeState;
  calendarId: string;
  /** "Kontrola", 30 minutes: eligible. */
  examId: string;
  /** "Konzultace", 20 minutes: eligible. */
  consultId: string;
  /** "Odběr krve", 15 minutes: never offered. */
  bloodTestId: string;
  tags: ExtensionTags;
};

export function inventedClinic(clock: { now(): Date }): InventedClinic {
  const state = new FakeState(clock);
  const calendarId = state.newId();
  state.calendars.push({
    id: calendarId,
    name: "MUDr. Smyšlená",
    userId: null,
    deletedAt: null,
  });
  const examId = state.newId();
  const consultId = state.newId();
  const bloodTestId = state.newId();
  state.requestTypes.push(
    {
      id: examId,
      name: "Kontrola",
      reservationLength: 30,
      calendarIds: [calendarId],
    },
    {
      id: consultId,
      name: "Konzultace",
      reservationLength: 20,
      calendarIds: [calendarId],
    },
    {
      id: bloodTestId,
      name: "Odběr krve",
      reservationLength: 15,
      calendarIds: [calendarId],
    },
  );
  const tags = Object.fromEntries(
    Object.entries(EXTENSION_TAG_NAMES).map(([key, name]) => {
      const id = state.newId();
      state.tags.push({ id, name });
      return [key, id];
    }),
  ) as InventedClinic["tags"];
  // Weekday mornings 8:00 to 12:00, one block each; dates counted on a plain calendar.
  const [year, month, day] = SIM_START.slice(0, 10).split("-").map(Number);
  for (let offset = 0; offset < OPEN_WEEKS * 7; offset++) {
    const date = new Date(
      Date.UTC(year as number, (month as number) - 1, (day as number) + offset),
    );
    if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
    const ymd = date.toISOString().slice(0, 10);
    state.blocks.push({
      id: state.newId(),
      calendarId,
      start: prague(`${ymd}T08:00`),
      end: prague(`${ymd}T12:00`),
    });
  }
  return { state, calendarId, examId, consultId, bloodTestId, tags };
}

export type PatientSetup = {
  /** Appointments of "Kontrola", Prague time. */
  exams?: string[];
  /** Appointments of "Konzultace", Prague time. */
  consults?: string[];
  /** An appointment of "Odběr krve", Prague time. */
  bloodTest?: string;
  /** The "Kontrola" request stays open: the clinic is still working on it. */
  open?: boolean;
  /** When the requests were created, Prague time; the simulation's start otherwise. */
  since?: string;
  /** Without the app, a phone or an e-mail: Medevio stores our messages but cannot deliver. */
  unreachable?: boolean;
  /** Tags on the patient's "Kontrola" request, by key. */
  tags?: (keyof ExtensionTags)[];
};

/** A patient with a request per type they have appointments of; returns the patient's id. */
export function addPatient(
  clinic: InventedClinic,
  fullName: string,
  setup: PatientSetup,
): string {
  const { state } = clinic;
  const [name = fullName, surname = ""] = fullName.split(" ");
  const patientId = state.newId();
  state.patients.push({
    id: patientId,
    name,
    surname,
    reachable: !setup.unreachable,
  });
  const request = (typeId: string, tagIds: string[]) => {
    const id = state.newId();
    state.requests.push({
      id,
      patientId,
      typeId,
      createdAt: setup.since ? prague(setup.since) : state.now().toISOString(),
      doneAt: null,
      tagIds,
      inClinic: true,
      paymentStatus: null,
    });
    return id;
  };
  if (setup.exams?.length) {
    const id = request(
      clinic.examId,
      (setup.tags ?? []).map((key) => clinic.tags[key]),
    );
    for (const start of setup.exams)
      state.book(id, clinic.calendarId, prague(start));
    if (setup.open) state.request(id).doneAt = null;
  }
  if (setup.consults?.length) {
    const id = request(clinic.consultId, []);
    for (const start of setup.consults)
      state.book(id, clinic.calendarId, prague(start));
  }
  if (setup.bloodTest) {
    const id = request(clinic.bloodTestId, []);
    state.book(id, clinic.calendarId, prague(setup.bloodTest));
  }
  return patientId;
}
