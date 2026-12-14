import type { Calendar, RequestType } from "./clinic-context.ts";

// The clinic's settings tab (ticket 11, step 2): every request type Medevio has for the clinic,
// whether it is an eligible request type, and the calendars that offer it. Read-only: the
// administrator still changes ELIGIBLE_REQUEST_TYPE_IDS.

export type SettingsRow = {
  id: string;
  name: string;
  eligible: boolean;
  /** Names of the live calendars that offer the type, sorted. */
  calendars: string[];
};

export type ClinicSettings = {
  /** Eligible types first, then by name. */
  rows: SettingsRow[];
  /** Eligible ids the clinic has no request type for: a typo or a deleted type. */
  unknownEligibleIds: string[];
};

const byName = (a: string, b: string) => a.localeCompare(b, "cs");

export function clinicSettings(
  requestTypes: readonly RequestType[],
  calendars: readonly Calendar[],
  eligibleTypeIds: readonly string[],
): ClinicSettings {
  const eligible = new Set(eligibleTypeIds);
  const live = new Map(
    calendars.filter((c) => !c.deletedAt).map((c) => [c.id, c.name]),
  );
  const rows = requestTypes
    .map((type) => ({
      id: type.id,
      name: type.name,
      eligible: eligible.has(type.id),
      calendars: type.calendarIds
        .flatMap((id) => live.get(id) ?? [])
        .sort(byName),
    }))
    .sort(
      (a, b) =>
        Number(b.eligible) - Number(a.eligible) || byName(a.name, b.name),
    );
  const known = new Set(requestTypes.map((t) => t.id));
  return {
    rows,
    unknownEligibleIds: [...eligible].filter((id) => !known.has(id)),
  };
}
