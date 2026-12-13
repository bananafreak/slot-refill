import "server-only";
import { findExtensionTags, readClinicContext } from "../clinic-context.ts";
import type { MedevioClient } from "../medevio/client.ts";
import { HORIZON_MONTHS } from "../planner/candidates.ts";
import { WINDOW_DAYS } from "../planner/freed-slots.ts";
import type {
  CancelledReservation,
  Message,
  OpenSlot,
  PatientRequest,
  Reservation,
  RunConfig,
  Snapshot,
} from "../planner/snapshot.ts";
import { addPragueCalendar } from "../prague-time.ts";

// The Medevio adapter's read side: builds the planner's snapshot from the API. It decides
// nothing (the planner does); it only scopes reads (eligible types, the window, the calendars of cancelled
// appointments) and maps API shapes to domain ones. Field names come from the OpenAPI spec 1.0.46.

const PAGE = 100;
/** A run reads at most this many pages per search; more means the window needs splitting. */
const MAX_PAGES = 30;

type ReservationRow = {
  id: string;
  calendarId: string;
  start: string;
  end: string;
  canceledAt: string | null;
  note: string | null;
  patientRequestId: string | null;
};

type RequestFields = {
  id: string;
  patientId: string;
  createdAt: string;
  clinicId: string | null;
  userECRF: { id: string };
  tags: { id: string }[];
  payment: { status: string } | null;
  patient: { name: string; surname: string };
};

type ReservationSearchRow = ReservationRow & {
  patientRequest: RequestFields | null;
};

type RequestSearchRow = RequestFields & {
  isInClinic: boolean;
  reservations: ReservationRow[];
};

type SlotRow = {
  calendarId: string;
  start: string;
  end: string;
  windowId: string | null;
  type: "regular" | "groupEvent";
};

/** Searches page by page; refuses to go on past MAX_PAGES rather than plan on part of the data. */
async function searchAll<T>(
  medevio: MedevioClient,
  path: string,
  body: Record<string, unknown>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await medevio.post<T[]>(path, {
      ...body,
      pagination: { limit: PAGE, offset: page * PAGE },
    });
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
  throw new Error(`${path} returned more than ${MAX_PAGES * PAGE} rows`);
}

/** A request's thread, oldest first, all pages. */
async function readMessages(
  medevio: MedevioClient,
  requestId: string,
): Promise<Message[]> {
  const messages: (Message & { id: string })[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const after = messages.at(-1)?.id;
    const batch = await medevio.get<(Message & { id: string })[]>(
      `/patientRequests/${encodeURIComponent(requestId)}/messages?limit=${PAGE}${after ? `&afterMessageId=${after}` : ""}`,
    );
    messages.push(...batch);
    if (batch.length < PAGE) break;
  }
  return messages.map(({ createdAt, senderType, origin, text }) => ({
    createdAt,
    senderType,
    origin,
    text,
  }));
}

const toReservation = (
  row: ReservationRow,
  requestId: string,
): Reservation => ({
  id: row.id,
  requestId,
  start: row.start,
  end: row.end,
  calendarId: row.calendarId,
  canceledAt: row.canceledAt,
  note: row.note,
});

function toRequest(
  fields: RequestFields,
  inClinic: boolean,
  reservations: ReservationRow[],
): PatientRequest {
  return {
    id: fields.id,
    patientId: fields.patientId,
    patientName: `${fields.patient.name} ${fields.patient.surname}`,
    typeId: fields.userECRF.id,
    createdAt: fields.createdAt,
    inClinic,
    paymentStatus: fields.payment?.status ?? null,
    tagIds: fields.tags.map((tag) => tag.id),
    reservations: reservations.map((row) => toReservation(row, fields.id)),
    messages: [],
  };
}

export async function readSnapshot(
  medevio: MedevioClient,
  config: RunConfig,
  now: Date,
): Promise<Snapshot> {
  const [context, clinic] = await Promise.all([
    readClinicContext(medevio),
    medevio.clinic(),
  ]);
  const tags = findExtensionTags(context.tags);
  const windowEnd = addPragueCalendar(now, { days: WINDOW_DAYS });
  const eligible = { userECRFIds: config.eligibleTypeIds };
  const snapshot: Snapshot = {
    now,
    cancelled: [],
    requests: [],
    openSlots: [],
    requestTypes: context.requestTypes.map(({ id, calendarIds }) => ({
      id,
      calendarIds,
    })),
    tags,
  };

  const cancelledRows = await searchAll<ReservationSearchRow>(
    medevio,
    "/calendar/reservations/search",
    {
      filter: {
        since: now.toISOString(),
        until: windowEnd.toISOString(),
        canceled: true,
        patientRequestFilter: eligible,
      },
    },
  );
  for (const row of cancelledRows) {
    const request = row.patientRequest;
    if (!request || !row.canceledAt) continue;
    snapshot.cancelled.push({
      ...toReservation(row, request.id),
      canceledAt: row.canceledAt,
      typeId: request.userECRF.id,
      patientId: request.patientId,
    } satisfies CancelledReservation);
  }
  if (snapshot.cancelled.length === 0) return snapshot;

  const calendarIds = [...new Set(snapshot.cancelled.map((r) => r.calendarId))];
  const pairs = [
    ...new Map(
      snapshot.cancelled.map((r) => [`${r.typeId}|${r.calendarId}`, r]),
    ).values(),
  ];
  const [openSlots, activeRows, taggedRows, optedOutRows] = await Promise.all([
    Promise.all(
      pairs.map(async ({ typeId, calendarId }) => {
        const rows = await medevio.post<SlotRow[]>(
          "/calendar/available-slots/search",
          {
            userECRFId: typeId,
            filter: {
              calendarIds: [calendarId],
              since: now.toISOString(),
              until: windowEnd.toISOString(),
            },
          },
        );
        return rows.map(
          (row): OpenSlot => ({
            calendarId: row.calendarId,
            typeId,
            start: row.start,
            end: row.end,
            windowId: row.windowId,
            group: row.type !== "regular",
          }),
        );
      }),
    ),
    // Later appointments: the candidates, and the marks our moves left.
    searchAll<ReservationSearchRow>(medevio, "/calendar/reservations/search", {
      filter: {
        since: now.toISOString(),
        until: addPragueCalendar(now, {
          months: HORIZON_MONTHS,
        }).toISOString(),
        canceled: false,
        calendarIds,
        patientRequestFilter: eligible,
      },
    }),
    // The queue, with every appointment of each request; done or not (spec: Done requests).
    searchAll<RequestSearchRow>(medevio, "/patientRequests/search", {
      filter: { tags: [tags.interest], ...eligible },
    }),
    // Opt-out holds for the patient, whatever request it sits on.
    searchAll<RequestSearchRow>(medevio, "/patientRequests/search", {
      filter: { tags: [tags.optOut] },
    }),
  ]);
  snapshot.openSlots = openSlots.flat();

  const requests = new Map<string, PatientRequest>();
  const byRequest = new Map<string, ReservationSearchRow[]>();
  for (const row of activeRows) {
    if (!row.patientRequest) continue;
    const rows = byRequest.get(row.patientRequest.id) ?? [];
    byRequest.set(row.patientRequest.id, [...rows, row]);
  }
  for (const rows of byRequest.values()) {
    const fields = rows[0]?.patientRequest as RequestFields;
    requests.set(
      fields.id,
      toRequest(fields, fields.clinicId === clinic.id, rows),
    );
  }
  // A search row carries all of the request's appointments: it replaces the windowed one.
  for (const row of [...optedOutRows, ...taggedRows]) {
    requests.set(row.id, toRequest(row, row.isInClinic, row.reservations));
  }
  const queue = taggedRows.filter((row) => row.isInClinic);
  const threads = await Promise.all(
    queue.map((row) => readMessages(medevio, row.id)),
  );
  queue.forEach((row, index) => {
    const request = requests.get(row.id);
    if (request) request.messages = threads[index] ?? [];
  });
  snapshot.requests = [...requests.values()];
  return snapshot;
}
