import "server-only";
import type { ClinicContext } from "../clinic-context.ts";
import { findExtensionTags } from "../clinic-context.ts";
import type { MedevioClient } from "../medevio/client.ts";
import type { Booking, History } from "../overview/history.ts";
import { HORIZON_MONTHS } from "../planner/candidates.ts";
import type {
  CancelledReservation,
  PatientRequest,
  RunConfig,
} from "../planner/snapshot.ts";
import { addPragueCalendar } from "../prague-time.ts";
import { readThreads, searchAll } from "./read-pages.ts";
import {
  type RequestFields,
  type RequestSearchRow,
  type ReservationSearchRow,
  toRequest,
} from "./read-snapshot.ts";

// The overview's read side (ticket 07): the period's history from Medevio, derived on every load
// (ADR-004). Like the snapshot it decides nothing; it scopes the reads and maps API shapes.

/** An appointment as the trace sees it: who holds the time, since when, with which note. */
export const toBooking = (row: ReservationSearchRow): Booking => ({
  calendarId: row.calendarId,
  start: row.start,
  end: row.end,
  createdAt: row.createdAt,
  note: row.note,
  requestId: row.patientRequest?.id ?? null,
  patientName: row.patientRequest
    ? `${row.patientRequest.patient.name} ${row.patientRequest.patient.surname}`
    : null,
});

/**
 * Cancelled appointments of eligible types from the period's start on, whoever has those times
 * now, and every request involved with its thread. A cancellation in the period starts after it,
 * and a mover's old appointment lies within the candidates' horizon, so both searches reach that far.
 */
export async function readHistory(
  medevio: MedevioClient,
  context: ClinicContext,
  clinicId: string,
  config: RunConfig,
  since: Date,
  now: Date,
): Promise<History> {
  const tags = findExtensionTags(context.tags);
  const until = addPragueCalendar(now, { months: HORIZON_MONTHS });
  const eligible = { userECRFIds: config.eligibleTypeIds };
  const range = { since: since.toISOString(), until: until.toISOString() };
  const cancelledRows = await searchAll<ReservationSearchRow>(
    medevio,
    "/calendar/reservations/search",
    { filter: { ...range, canceled: true, patientRequestFilter: eligible } },
  );
  const cancelled: CancelledReservation[] = cancelledRows.flatMap((row) =>
    row.patientRequest && row.canceledAt
      ? [
          {
            id: row.id,
            requestId: row.patientRequest.id,
            start: row.start,
            end: row.end,
            calendarId: row.calendarId,
            canceledAt: row.canceledAt,
            note: row.note,
            typeId: row.patientRequest.userECRF.id,
            patientId: row.patientRequest.patientId,
          },
        ]
      : [],
  );
  const history: History = {
    now,
    since,
    cancelled,
    requests: [],
    bookings: [],
    tags,
  };
  if (cancelled.length === 0) return history;

  const calendarIds = [...new Set(cancelled.map((r) => r.calendarId))];
  const [activeRows, ...taggedRows] = await Promise.all([
    // Whoever has the times now, any request type: our movers and the front desk's bookings.
    searchAll<ReservationSearchRow>(medevio, "/calendar/reservations/search", {
      filter: { ...range, canceled: false, calendarIds },
    }),
    // Queue joins and opt-outs answer offers; a patient may have moved on since.
    searchAll<RequestSearchRow>(medevio, "/patientRequests/search", {
      filter: { tags: [tags.interest], ...eligible },
    }),
    searchAll<RequestSearchRow>(medevio, "/patientRequests/search", {
      filter: { tags: [tags.optOut], ...eligible },
    }),
  ]);
  // A time refilled and freed again: the cancelled appointment in between took it too.
  history.bookings = [...activeRows, ...cancelledRows].map(toBooking);

  // A request's appointments come from both searches: a mover's old one is cancelled, the new one not.
  const byRequest = new Map<string, ReservationSearchRow[]>();
  for (const row of [...cancelledRows, ...activeRows]) {
    const request = row.patientRequest;
    if (!request || !config.eligibleTypeIds.includes(request.userECRF.id))
      continue;
    byRequest.set(request.id, [...(byRequest.get(request.id) ?? []), row]);
  }
  const requests = new Map<string, PatientRequest>();
  for (const rows of byRequest.values()) {
    const fields = rows[0]?.patientRequest as RequestFields;
    requests.set(
      fields.id,
      toRequest(fields, fields.clinicId === clinicId, rows),
    );
  }
  // A search row carries all of the request's appointments: it replaces the windowed one.
  for (const row of taggedRows.flat()) {
    requests.set(row.id, toRequest(row, row.isInClinic, row.reservations));
  }
  history.requests = [...requests.values()];
  // Offers, confirmations and queue messages: the trace's steps (ADR-004).
  await readThreads(
    medevio,
    history.requests.filter((request) => request.inClinic),
  );
  return history;
}
