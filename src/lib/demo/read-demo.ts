import "server-only";
import { readClinicContext } from "../clinic-context.ts";
import type { MedevioClient } from "../medevio/client.ts";
import { WINDOW_DAYS } from "../planner/freed-slots.ts";
import type { RunConfig } from "../planner/snapshot.ts";
import { readHistory, toBooking } from "../run/read-history.ts";
import { searchAll } from "../run/read-pages.ts";
import type { ReservationSearchRow } from "../run/read-snapshot.ts";
import { findAppointmentToCancel } from "../seed/cancel.ts";
import { findSeededPatients } from "../seed/clinic.ts";
import { buildDemo, type Demo } from "./demo.ts";

// The live demo's reads (ticket 10): the overview's history of the last day, the eligible types'
// appointments ahead for the calendar pane, and the seeded appointment the button would cancel.
// Decides nothing; `buildDemo` does.

const DAY = 24 * 60 * 60_000;

export type DemoRead = {
  clinicName: string;
  calendarNames: Map<string, string>;
  demo: Demo;
  /** The seeded appointment the cancel button takes; null when the next cycle needs one. */
  toCancel: { start: string } | null;
};

export async function readDemo(
  medevio: MedevioClient,
  config: RunConfig,
  now: Date,
): Promise<DemoRead> {
  const [clinic, context] = await Promise.all([
    medevio.clinic(),
    readClinicContext(medevio),
  ]);
  // A demo cycle lives as long as its offer links: the last day, never before the switch-on.
  const since = new Date(
    Math.max(now.getTime() - DAY, config.activeSince.getTime()),
  );
  const until = new Date(now.getTime() + WINDOW_DAYS * DAY);
  const [history, rows, toCancel, seeded] = await Promise.all([
    readHistory(medevio, context, clinic.id, config, since, now),
    searchAll<ReservationSearchRow>(medevio, "/calendar/reservations/search", {
      filter: {
        since: now.toISOString(),
        until: until.toISOString(),
        canceled: false,
        patientRequestFilter: { userECRFIds: config.eligibleTypeIds },
      },
    }),
    findAppointmentToCancel(medevio),
    findSeededPatients(medevio),
  ]);
  const appointments = rows.map((row) => ({
    ...toBooking(row),
    patientId: row.patientRequest?.patientId ?? null,
  }));
  return {
    clinicName: clinic.name,
    calendarNames: new Map(context.calendars.map((c) => [c.id, c.name])),
    demo: buildDemo(
      history,
      appointments,
      Object.values(seeded).map((patient) => patient.id),
    ),
    toCancel: toCancel ? { start: toCancel.start } : null,
  };
}
