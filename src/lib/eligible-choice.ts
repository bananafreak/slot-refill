import "server-only";
import { BlobNotFoundError, del, get, put } from "@vercel/blob";

// The clinic's own choice of eligible request types (ticket 13, ADR-008): one private file in
// Vercel Blob per clinic. While there is none, ELIGIBLE_REQUEST_TYPE_IDS applies.

export type SavedChoice = { typeIds: string[]; changedAt: Date };

type Env = Record<string, string | undefined>;

/** One file per clinic, so a deployment over another clinic never reads this one's choice. */
function pathname(clinicSlug: string): string {
  return `eligible-types/${clinicSlug}.json`;
}

/** Whether the deployment has a Blob store; without one nothing is saved and the variable applies. */
export function choiceStoreConfigured(env: Env = process.env): boolean {
  return Boolean(
    env.BLOB_READ_WRITE_TOKEN?.trim() || env.BLOB_STORE_ID?.trim(),
  );
}

export function serializeChoice(typeIds: readonly string[], now: Date): string {
  const ids = [...new Set(typeIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) {
    // Switching every type off is the stop switch's job, not an empty list.
    throw new Error("At least one request type must stay eligible");
  }
  return JSON.stringify({ typeIds: ids, changedAt: now.toISOString() });
}

/**
 * The saved file read back. A file it cannot read throws: guessing would offer types the clinic
 * switched off.
 */
export function parseChoice(text: string): SavedChoice {
  const data: unknown = JSON.parse(text);
  if (typeof data !== "object" || data === null) throw unreadable();
  const { typeIds, changedAt } = data as Record<string, unknown>;
  const at = new Date(typeof changedAt === "string" ? changedAt : Number.NaN);
  if (
    !Array.isArray(typeIds) ||
    typeIds.length === 0 ||
    !typeIds.every((id) => typeof id === "string" && id.trim() !== "") ||
    Number.isNaN(at.getTime())
  ) {
    throw unreadable();
  }
  return { typeIds, changedAt: at };
}

const unreadable = () =>
  new Error("The saved choice of eligible request types is unreadable");

/** The clinic's saved choice, or null when none is saved or the deployment has no store. */
export async function readChoice(
  clinicSlug: string,
  env: Env = process.env,
): Promise<SavedChoice | null> {
  if (!choiceStoreConfigured(env)) return null;
  // Past the CDN: a switch must hold for the very next run.
  const result = await get(pathname(clinicSlug), {
    access: "private",
    useCache: false,
  });
  if (!result || result.statusCode !== 200) return null;
  return parseChoice(await new Response(result.stream).text());
}

export async function saveChoice(
  clinicSlug: string,
  typeIds: readonly string[],
  now: Date,
  env: Env = process.env,
): Promise<void> {
  if (!choiceStoreConfigured(env)) {
    throw new Error("No Blob store: connect one to the Vercel project");
  }
  await put(pathname(clinicSlug), serializeChoice(typeIds, now), {
    access: "private",
    allowOverwrite: true,
    contentType: "application/json",
  });
}

/** Back to ELIGIBLE_REQUEST_TYPE_IDS: the demo's Reset. */
export async function clearChoice(
  clinicSlug: string,
  env: Env = process.env,
): Promise<void> {
  if (!choiceStoreConfigured(env)) return;
  try {
    await del(pathname(clinicSlug));
  } catch (error) {
    // Nothing saved is already the state a reset wants.
    if (!(error instanceof BlobNotFoundError)) throw error;
  }
}
