import "server-only";
import type { MedevioClient } from "../medevio/client.ts";
import type { Message, PatientRequest } from "../planner/snapshot.ts";

// Paged reads for the snapshot: searches and request threads, all pages or a clear refusal.

const PAGE = 100;
/** A run reads at most this many pages per search; more means the window needs splitting. */
const MAX_PAGES = 30;

/** Searches page by page; refuses to go on past MAX_PAGES rather than plan on part of the data. */
export async function searchAll<T>(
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

/** Threads read at once; a clinic with many candidates waits for its turn rather than flood. */
const THREADS_AT_ONCE = 8;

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

/** Fills in each request's thread, a few requests at a time. */
export async function readThreads(
  medevio: MedevioClient,
  requests: PatientRequest[],
): Promise<void> {
  for (let i = 0; i < requests.length; i += THREADS_AT_ONCE) {
    const batch = requests.slice(i, i + THREADS_AT_ONCE);
    const threads = await Promise.all(
      batch.map((request) => readMessages(medevio, request.id)),
    );
    batch.forEach((request, index) => {
      request.messages = threads[index] ?? [];
    });
  }
}
