import "server-only";
import type { MedevioClient } from "./medevio/client.ts";

// What the extension needs to know about the clinic before it can do anything: its calendars,
// its request types and the three tags it works with. Read live from Medevio; nothing is stored.

export type Calendar = {
  id: string;
  name: string;
  /** The doctor who owns the calendar; null for a shared calendar. */
  userId: string | null;
  deletedAt: string | null;
};

export type RequestType = {
  /** The `userECRFId` used by slot search and request creation. */
  id: string;
  name: string;
  /** Default appointment length in minutes. */
  reservationLength: number;
  requiresReservation: boolean;
  /** Calendars that offer this type. */
  calendarIds: string[];
};

export type Tag = { id: string; name: string };

/** The tags the clinic creates once (spec: Tags); the extension finds their ids by name. */
export const EXTENSION_TAG_NAMES = {
  interest: "Dřívější termín: chce",
  optOut: "Dřívější termín: nechce nabídky",
  offerSent: "Dřívější termín: nabídka odeslána",
} as const;

export type ExtensionTags = Record<keyof typeof EXTENSION_TAG_NAMES, string>;

const normalise = (name: string) => name.trim().toLocaleLowerCase("cs");

export function findExtensionTags(tags: readonly Tag[]): ExtensionTags {
  const found: Partial<ExtensionTags> = {};
  const missing: string[] = [];
  const duplicated: string[] = [];
  for (const [key, name] of Object.entries(EXTENSION_TAG_NAMES)) {
    const matches = tags.filter(
      (tag) => normalise(tag.name) === normalise(name),
    );
    if (matches.length > 1) duplicated.push(`"${name}"`);
    else if (matches[0]) found[key as keyof ExtensionTags] = matches[0].id;
    else missing.push(`"${name}"`);
  }
  if (duplicated.length > 0) {
    throw new Error(
      `The clinic has more than one request tag named ${duplicated.join(", ")}; keep one`,
    );
  }
  if (missing.length > 0) {
    throw new Error(
      `Create these request tags in Medevio first: ${missing.join(", ")}`,
    );
  }
  return found as ExtensionTags;
}

/**
 * The calendar names worth showing beside a slot: the live calendars', and none when the clinic
 * has only one, as then every row would carry the same name.
 */
export function shownCalendarNames(
  calendars: readonly Calendar[],
): Map<string, string> {
  const live = calendars.filter((c) => !c.deletedAt);
  return new Map(live.length > 1 ? live.map((c) => [c.id, c.name]) : []);
}

export type ClinicContext = {
  calendars: Calendar[];
  requestTypes: RequestType[];
  tags: Tag[];
};

export async function readClinicContext(
  medevio: MedevioClient,
): Promise<ClinicContext> {
  const [calendars, requestTypes, tags] = await Promise.all([
    // One page of the API's maximum (100) covers any real clinic; page when one needs it.
    medevio.post<Calendar[]>("/calendar/search", {
      pagination: { limit: 100 },
    }),
    medevio.post<RequestType[]>("/patientRequestTypes/search", {}),
    medevio.get<Tag[]>("/tags?type=patient_request"),
  ]);
  return { calendars, requestTypes, tags };
}
