import "server-only";
import type { MedevioClient, MedevioConfig } from "../medevio/client.ts";
import type { SeededRequest, SeedRole, Slot } from "./plan.ts";
import { SEED_PATIENTS, SEED_SOURCE } from "./roster.ts";

// The seed's reads from the test clinic (the seeded patients, their requests, available slots)
// and what both seed scripts share.

/** The seed writes test data and cancels appointments: never anywhere but the test API. */
export function assertTestApi(config: MedevioConfig): void {
  if (new URL(config.baseUrl).hostname !== "api.medevio.dev") {
    throw new Error(
      "The seed scripts run only against the test API, api.medevio.dev",
    );
  }
}

/** MIN_LEAD_HOURS as the extension reads it (.env.example), 3 when unset. */
export function minLeadHours(env = process.env): number {
  const hours = Number(env.MIN_LEAD_HOURS ?? 3);
  if (!Number.isFinite(hours) || hours < 0) {
    throw new Error("MIN_LEAD_HOURS must be a number of hours");
  }
  return hours;
}

export const inPrague = (iso: string) =>
  new Date(iso).toLocaleString("cs-CZ", {
    timeZone: "Europe/Prague",
    weekday: "short",
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

type PatientRow = { id: string; externalIds: string[] };

/** The seeded patients already in the clinic, by role. */
export async function findSeededPatients(
  medevio: MedevioClient,
): Promise<Partial<Record<SeedRole, string>>> {
  const roles = Object.entries(SEED_PATIENTS) as [
    SeedRole,
    (typeof SEED_PATIENTS)[SeedRole],
  ][];
  const rows = await medevio.post<PatientRow[]>("/patients/search", {
    filter: {
      externalIds: roles.map(([, patient]) => patient.externalId),
      externalIdSource: SEED_SOURCE,
      inClinic: true,
    },
    pagination: { limit: 100 },
  });
  const found: Partial<Record<SeedRole, string>> = {};
  for (const [role, patient] of roles) {
    const matches = rows.filter((row) =>
      row.externalIds.includes(patient.externalId),
    );
    if (matches.length > 1) {
      throw new Error(`More than one seeded patient "${patient.externalId}"`);
    }
    if (matches[0]) found[role] = matches[0].id;
  }
  return found;
}

type ReservationRow = {
  id: string;
  start: string;
  canceledAt: string | null;
};

export type RequestRow = {
  id: string;
  isInClinic: boolean;
  userECRF: { id: string };
  tags: { id: string }[];
  reservations: ReservationRow[];
};

/** The patient's requests of these types in this clinic, with their appointments. */
export async function readRequests(
  medevio: MedevioClient,
  patientId: string,
  typeIds: string[],
): Promise<RequestRow[]> {
  const rows = await medevio.post<RequestRow[]>("/patientRequests/search", {
    filter: { patientId, userECRFIds: typeIds },
    pagination: { limit: 100 },
  });
  return rows.filter((row) => row.isInClinic);
}

export const toSeededRequest = (row: RequestRow): SeededRequest => ({
  id: row.id,
  typeId: row.userECRF.id,
  tagIds: row.tags.map((tag) => tag.id),
  appointmentStarts: row.reservations
    .filter((reservation) => !reservation.canceledAt)
    .map((reservation) => reservation.start),
});

type SlotRow = Slot & { type: "regular" | "groupEvent" };

/** Available slots of the request type in one calendar, earliest first; no group events. */
export async function readAvailableSlots(
  medevio: MedevioClient,
  typeId: string,
  calendarId: string,
  since: Date,
  until: Date,
): Promise<Slot[]> {
  const rows = await medevio.post<SlotRow[]>(
    "/calendar/available-slots/search",
    {
      userECRFId: typeId,
      filter: {
        calendarIds: [calendarId],
        since: since.toISOString(),
        until: until.toISOString(),
      },
    },
  );
  return rows
    .filter((row) => row.type === "regular" && row.calendarId === calendarId)
    .map(({ start, end, calendarId, windowId }) => ({
      start,
      end,
      calendarId,
      windowId,
    }))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
