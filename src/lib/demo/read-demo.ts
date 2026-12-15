import "server-only";
import { readClinicContext, shownCalendarNames } from "../clinic-context.ts";
import type { MedevioClient } from "../medevio/client.ts";
import { WINDOW_DAYS } from "../planner/freed-slots.ts";
import type { RunConfig } from "../planner/snapshot.ts";
import { readHistory, toBooking } from "../run/read-history.ts";
import { searchAll } from "../run/read-pages.ts";
import type { ReservationSearchRow } from "../run/read-snapshot.ts";
import { findSeededPatients } from "../seed/clinic.ts";
import { buildDemo, type Demo } from "./demo.ts";

// The live demo's reads (ticket 10): the overview's history of the last day, the eligible types'
// appointments ahead for the calendar pane, and the seeded patients the demo may cancel for.
// Decides nothing; `buildDemo` does.

const DAY = 24 * 60 * 60_000;

export type DemoRead = {
  calendarNames: Map<string, string>;
  typeNames: Map<string, string>;
  /** The clinic's eligible request types, shown over the calendar. */
  eligibleTypeIds: string[];
  demo: Demo;
  /** Nothing cancelled ahead: every change in the demo starts with one, a move too. */
  pristine: boolean;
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
  const [history, rows, seeded, cancelled] = await Promise.all([
    readHistory(medevio, context, clinic.id, config, since, now),
    searchAll<ReservationSearchRow>(medevio, "/calendar/reservations/search", {
      filter: {
        since: now.toISOString(),
        until: until.toISOString(),
        // Every type: the calendar shows the ones never offered too.
        canceled: false,
      },
    }),
    findSeededPatients(medevio),
    medevio.post<ReservationSearchRow[]>("/calendar/reservations/search", {
      filter: {
        since: now.toISOString(),
        until: until.toISOString(),
        canceled: true,
      },
      pagination: { limit: 100 },
    }),
  ]);
  // Only appointments with a request: a time blocked in the calendar has no patient to show.
  const appointments = rows
    .filter((row) => row.patientRequest)
    .map((row) => ({
      ...toBooking(row),
      patientId: row.patientRequest?.patientId ?? null,
      typeId: row.patientRequest?.userECRF.id ?? null,
    }));
  return {
    calendarNames: shownCalendarNames(context.calendars),
    typeNames: new Map(context.requestTypes.map((t) => [t.id, t.name])),
    eligibleTypeIds: config.eligibleTypeIds,
    pristine: !cancelled.some((row) => row.canceledAt),
    demo: buildDemo(
      history,
      appointments,
      Object.values(seeded).map((patient) => patient.id),
      config.eligibleTypeIds,
      cancelled.flatMap((row) =>
        row.patientRequest
          ? [
              {
                start: row.start,
                calendarId: row.calendarId,
                typeId: row.patientRequest.userECRF.id,
              },
            ]
          : [],
      ),
    ),
  };
}
