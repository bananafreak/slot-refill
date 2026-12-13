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
  const byName = new Map(tags.map((tag) => [normalise(tag.name), tag.id]));
  const found: Partial<ExtensionTags> = {};
  const missing: string[] = [];
  for (const [key, name] of Object.entries(EXTENSION_TAG_NAMES)) {
    const id = byName.get(normalise(name));
    if (id) found[key as keyof ExtensionTags] = id;
    else missing.push(`"${name}"`);
  }
  if (missing.length > 0) {
    throw new Error(
      `Create these request tags in Medevio first: ${missing.join(", ")}`,
    );
  }
  return found as ExtensionTags;
}

// One page of the API's maximum (100) covers any real clinic; paging can come when one needs it.
const readCalendars = (medevio: MedevioClient) =>
  medevio.post<Calendar[]>("/calendar/search", { pagination: { limit: 100 } });

export type ClinicContext = {
  calendars: Calendar[];
  requestTypes: RequestType[];
  tags: Tag[];
};

export async function readClinicContext(
  medevio: MedevioClient,
): Promise<ClinicContext> {
  const [calendars, requestTypes, tags] = await Promise.all([
    readCalendars(medevio),
    medevio.post<RequestType[]>("/patientRequestTypes/search", {}),
    medevio.get<Tag[]>("/tags?type=patient_request"),
  ]);
  return { calendars, requestTypes, tags };
}
