import "server-only";
import { findExtensionTags, readClinicContext } from "../clinic-context.ts";
import { readChoice } from "../eligible-choice.ts";
import {
  type MedevioClient,
  type MedevioConfig,
  medevioConfigFromEnv,
} from "../medevio/client.ts";
import { searchAll } from "../run/read-pages.ts";
import type { SeededRequest, SeedRole, Slot } from "./plan.ts";
import { SEED_PATIENTS, SEED_SOURCE, SEED_TYPES } from "./roster.ts";

// The seed's reads from the test clinic (its setup, the seeded patients, their requests,
// available slots) and what the seed scripts share.

/** The seed writes test data and cancels appointments: never anywhere but the test API. */
export function assertTestApi(config: MedevioConfig): void {
  if (new URL(config.baseUrl).hostname !== "api.medevio.dev") {
    throw new Error(
      "The seed scripts run only against the test API, api.medevio.dev",
    );
  }
}

/** MIN_LEAD_HOURS as the extension reads it, so the seed and a run agree on what is spent. */
export { minLeadHours } from "../run-config.ts";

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

export type SeededPatient = { id: string };

/** The seeded patients already in the clinic, by role. */
export async function findSeededPatients(
  medevio: MedevioClient,
): Promise<Partial<Record<SeedRole, SeededPatient>>> {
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
  const found: Partial<Record<SeedRole, SeededPatient>> = {};
  for (const [role, patient] of roles) {
    const matches = rows.filter((row) =>
      row.externalIds.includes(patient.externalId),
    );
    if (matches.length > 1) {
      throw new Error(`More than one seeded patient "${patient.externalId}"`);
    }
    const match = matches[0];
    if (match) found[role] = { id: match.id };
  }
  return found;
}

type ReservationRow = {
  id: string;
  calendarId: string;
  start: string;
  canceledAt: string | null;
};

export type RequestRow = {
  id: string;
  /** The request's patient as the API returns it. */
  patientId: string;
  isInClinic: boolean;
  userECRF: { id: string };
  tags: { id: string; name: string }[];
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
  typeId: row.userECRF.id,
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

/**
 * The calendar's cancelled appointments from now until `until`: a free slot overlapping one of
 * these times is freed and may still be on offer (ticket 10).
 */
export async function readCancelledTimes(
  medevio: MedevioClient,
  calendarId: string,
  since: Date,
  until: Date,
): Promise<{ start: string; end: string }[]> {
  const rows = await searchAll<ReservationRow & { end: string }>(
    medevio,
    "/calendar/reservations/search",
    {
      filter: {
        calendarIds: [calendarId],
        canceled: true,
        since: since.toISOString(),
        until: until.toISOString(),
      },
    },
  );
  return rows.map(({ start, end }) => ({ start, end }));
}

export type Setup = {
  eligibleTypeId: string;
  workTypeId: string;
  drivingTypeId: string;
  healthTypeId: string;
  schoolTypeId: string;
  followUpTypeId: string;
  calendarId: string;
  interestTagId: string;
};

/** The request types, calendar and tag the seed works with, checked against the clinic. */
export async function readSetup(medevio: MedevioClient): Promise<Setup> {
  const context = await readClinicContext(medevio);
  const requestType = (id: string) => {
    const found = context.requestTypes.find((t) => t.id === id);
    if (!found) throw new Error(`The clinic has no request type ${id}`);
    return found;
  };
  const eligible = requestType(SEED_TYPES.eligible);
  const work = requestType(SEED_TYPES.work);
  const driving = requestType(SEED_TYPES.driving);
  // Not required eligible: the clinic switches them on or off in its settings (ticket 13).
  const health = requestType(SEED_TYPES.health);
  const school = requestType(SEED_TYPES.school);
  const followUp = requestType(SEED_TYPES.followUp);
  // The clinic's saved choice when there is one (ticket 13), else the variable.
  const saved = await readChoice(medevioConfigFromEnv().clinicSlug);
  const eligibleIds =
    saved?.typeIds ??
    (process.env.ELIGIBLE_REQUEST_TYPE_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  for (const type of [eligible, work, driving]) {
    if (eligibleIds.length > 0 && !eligibleIds.includes(type.id)) {
      throw new Error(
        `The eligible request types lack ${type.name} ${type.id}`,
      );
    }
  }
  if (eligibleIds.includes(followUp.id)) {
    throw new Error(`The follow-up type ${followUp.id} must not be eligible`);
  }
  const calendarId = eligible.calendarIds[0];
  if (
    !calendarId ||
    [work, driving, health, school, followUp].some(
      (t) => !t.calendarIds.includes(calendarId),
    )
  ) {
    throw new Error("The seed's request types need one shared calendar");
  }
  return {
    eligibleTypeId: eligible.id,
    workTypeId: work.id,
    drivingTypeId: driving.id,
    healthTypeId: health.id,
    schoolTypeId: school.id,
    followUpTypeId: followUp.id,
    calendarId,
    interestTagId: findExtensionTags(context.tags).interest,
  };
}
