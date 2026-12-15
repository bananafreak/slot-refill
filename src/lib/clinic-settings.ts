import type { Calendar, RequestType } from "./clinic-context.ts";

// The clinic's settings tab (tickets 11 and 13): the request types the clinic may switch on or
// off, whether each is an eligible request type now, and the calendars that offer it.

export type SettingsRow = {
  id: string;
  name: string;
  eligible: boolean;
  /** Names of the live calendars that offer the type, sorted. */
  calendars: string[];
};

export type ClinicSettings = {
  /** By name: a switch never moves the row it is in. */
  rows: SettingsRow[];
  /** Eligible ids the clinic has no request type for: a typo or a deleted type. */
  unknownEligibleIds: string[];
  /** One live calendar names nothing worth a column. */
  showCalendars: boolean;
};

const byName = (a: string, b: string) => a.localeCompare(b, "cs");

/**
 * The types the tab lists: only those with a live calendar, as no other can be moved; with
 * `listed` (the test clinic's demo types), only those.
 */
export function clinicSettings(
  requestTypes: readonly RequestType[],
  calendars: readonly Calendar[],
  eligibleTypeIds: readonly string[],
  listed: readonly string[] | null = null,
): ClinicSettings {
  const eligible = new Set(eligibleTypeIds);
  const live = new Map(
    calendars.filter((c) => !c.deletedAt).map((c) => [c.id, c.name]),
  );
  const rows = requestTypes
    .filter((type) => !listed || listed.includes(type.id))
    .map((type) => ({
      id: type.id,
      name: type.name,
      eligible: eligible.has(type.id),
      calendars: type.calendarIds
        .flatMap((id) => live.get(id) ?? [])
        .sort(byName),
    }))
    .filter((row) => row.calendars.length > 0)
    .sort((a, b) => byName(a.name, b.name));
  const known = new Set(requestTypes.map((t) => t.id));
  return {
    rows,
    unknownEligibleIds: [...eligible].filter((id) => !known.has(id)),
    showCalendars: live.size > 1,
  };
}

/**
 * The eligible types after the clinic saves its switches: the listed types it switched on, and
 * any eligible type the tab does not list, untouched. Ids the form sends for a type it does not
 * list count for nothing.
 */
export function chosenTypes(
  eligibleTypeIds: readonly string[],
  rows: readonly SettingsRow[],
  switchedOn: readonly string[],
): string[] {
  const listed = new Set(rows.map((row) => row.id));
  return [
    ...eligibleTypeIds.filter((id) => !listed.has(id)),
    ...rows.filter((row) => switchedOn.includes(row.id)).map((row) => row.id),
  ];
}
