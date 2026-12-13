import "server-only";
import type { MedevioClient } from "../medevio/client.ts";
import { findSeededPatients, minLeadHours, readRequests } from "./clinic.ts";
import { nextAppointment } from "./plan.ts";
import { SEED_TYPES } from "./roster.ts";

// Cancelling the seeded appointment on the patient's behalf, the way the patient app does, so the
// test clinic gets a freed slot (ticket 02). Irreversible. `pnpm seed:cancel --go` and the live
// demo's button (ticket 10) both come here.

const REASON = "Nemohu přijít (testovací zrušení)";

export type AppointmentToCancel = {
  id: string;
  start: string;
  patientId: string;
  /** Every seeded patient in the clinic: the demo refuses anyone else (ticket 10). */
  seededPatientIds: string[];
};

/** The seeded patient's next appointment beyond the lead time, the one the seed booked. */
export async function findAppointmentToCancel(
  medevio: MedevioClient,
): Promise<AppointmentToCancel | null> {
  const seeded = await findSeededPatients(medevio);
  const patientId = seeded.freed?.id;
  if (!patientId) return null;
  // The same rule the seed uses to count the appointment to cancel as in place.
  const from = new Date(Date.now() + minLeadHours() * 60 * 60_000);
  const active = (await readRequests(medevio, patientId, [SEED_TYPES.eligible]))
    .flatMap((request) =>
      request.reservations.map((reservation) => ({
        ...reservation,
        owner: request.patientId,
      })),
    )
    .filter((reservation) => !reservation.canceledAt);
  const appointment = nextAppointment(active, from);
  if (!appointment) return null;
  return {
    id: appointment.id,
    start: appointment.start,
    // Whose request the API says holds the appointment, not the id we searched by.
    patientId: appointment.owner,
    seededPatientIds: Object.values(seeded).map((patient) => patient.id),
  };
}

export type Canceled = {
  canceledAt: string | null;
  canceledReason: string | null;
  canceledReasonText: string | null;
};

/** The API refuses a patient id that does not match the reservation's. */
export function cancelOnPatientsBehalf(
  medevio: MedevioClient,
  appointment: { id: string; patientId: string },
): Promise<Canceled> {
  return medevio.post<Canceled>(
    `/calendar/reservations/${appointment.id}/cancel`,
    { patientId: appointment.patientId, canceledReasonText: REASON },
  );
}
