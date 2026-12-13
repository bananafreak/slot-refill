// Moves a seeded patient's appointment to a later time on the patient's behalf, the way the patient
// app does, so Medevio fires "Změna termínu požadavku" with reservationChangedByPatient and the old
// time is freed (ticket 08). Irreversible like a cancellation: CLAUDE.md rule 5 wants Pavel's go for
// every run. `pnpm seed:reschedule` shows what it would move; `pnpm seed:reschedule --go` moves it.
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import {
  assertTestApi,
  findSeededPatients,
  inPrague,
  minLeadHours,
  readRequests,
} from "../src/lib/seed/clinic.ts";
import { nextAppointment } from "../src/lib/seed/plan.ts";
import { SEED_TYPES } from "../src/lib/seed/roster.ts";

const ROLE = "later1"; // Lucie Ukázková: her appointment ranks last among the candidates.
const REASON = "Hodí se mi později (testovací změna)";
const DAY = 24 * 60 * 60_000;

type SlotRow = {
  calendarId: string;
  start: string;
  end: string;
  type: "regular" | "groupEvent";
};
type Moved = { id: string; start: string; previousReservationId: string };

try {
  const go = process.argv.includes("--go");
  const config = medevioConfigFromEnv();
  assertTestApi(config);
  const medevio = createMedevioClient(config);

  const patientId = (await findSeededPatients(medevio))[ROLE]?.id;
  if (!patientId) throw new Error(`No seeded ${ROLE}: run pnpm seed --write`);
  const from = new Date(Date.now() + minLeadHours() * 60 * 60_000);
  const requests = await readRequests(medevio, patientId, [
    SEED_TYPES.eligible,
  ]);
  const active = requests
    .flatMap((request) =>
      request.reservations.map((reservation) => ({ request, reservation })),
    )
    .filter(({ reservation }) => !reservation.canceledAt);
  const appointment = nextAppointment(
    active.map(({ reservation }) => reservation),
    from,
  );
  const request = active.find(
    ({ reservation }) => reservation.id === appointment?.id,
  )?.request;
  if (!appointment || !request) {
    throw new Error(
      `The seeded ${ROLE} has no appointment to move: run pnpm seed --write`,
    );
  }

  // The first time a week or more later that the patient app would offer this patient.
  const since = new Date(Date.parse(appointment.start) + 7 * DAY);
  const slots = await medevio.post<SlotRow[]>(
    "/calendar/available-slots/search",
    {
      userECRFId: SEED_TYPES.eligible,
      filter: {
        calendarIds: [appointment.calendarId],
        patientId,
        forPatient: true,
        rescheduledPatientRequestId: request.id,
        excludePatientConflicts: true,
        since: since.toISOString(),
        until: new Date(since.getTime() + 60 * DAY).toISOString(),
      },
    },
  );
  const slot = slots
    .filter((row) => row.type === "regular")
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  if (!slot) throw new Error("No later time the patient could choose");

  const old = inPrague(appointment.start);
  const later = inPrague(slot.start);
  if (!go) {
    console.log(`Would move the appointment on ${old} to ${later}.`);
    console.log("Irreversible. Move it with: pnpm seed:reschedule --go");
  } else {
    const moved = await medevio.post<Moved>(
      `/calendar/reservations/${appointment.id}/reschedule`,
      {
        patientId,
        timeSlot: {
          calendarId: slot.calendarId,
          start: slot.start,
          end: slot.end,
        },
        reasonText: REASON,
      },
    );
    console.log(`Moved the appointment on ${old} to ${inPrague(moved.start)}.`);
    console.log(
      `Old reservation ${moved.previousReservationId}, new ${moved.id}.`,
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
