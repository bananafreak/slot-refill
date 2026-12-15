import type { Demo, OfferState } from "./demo.ts";

// How the live demo (ticket 10) re-reads the clinic by itself: only after a cancel or a patient's
// answer, never on a timer while nothing happens. Pure: the client component only runs the timer
// this decides.

/** Reading while a cancel's offers, or the wave after an answer, are awaited. */
const WAITING_MS = 2_000;
/** Medevio's webhook and the run take seconds; past this the wait ends. */
const GIVE_UP_MS = 30_000;
/** A move frees the patient's old time; its wave goes out within this, if anyone fits it. */
const FOLLOW_MS = 20_000;
/**
 * The run sends a wave's offers one after another, about half a second apart: reading goes on
 * after an offer arrives until none came for this long, so the page shows the whole wave.
 */
const SETTLE_MS = 4_000;

/** The message a patient page in the demo sends its parent after an answer. */
export const OFFER_ANSWERED = "slot-refill:offer-answered";
/** After a failed read, so a Medevio outage or rate limit is not hammered. */
const BACK_OFF_MS = 20_000;

/** The newest offer sent: what a cancel waits for (an old link expiring does not count). */
export function demoVersion(demo: Demo): { arrival: string } {
  const newest = demo.offers.reduce(
    (latest, o) => (o.sentAt > latest ? o.sentAt : latest),
    "",
  );
  return { arrival: newest };
}

type Page = { path: string; state: OfferState };

/**
 * The patient pages to reload in the background after a read. Once someone answered, theirs. Once
 * someone answered or a new wave went out, every page still to answer: its offered time may be
 * gone, or a newly freed one may fit it. A page new in this read is loading for the first time; a
 * decided page changes only with its own state. Only `loaded` pages: reloading a frame whose page
 * is still on its way stops that load and leaves the frame empty, and it reads the clinic anyway.
 */
export function pagesToReload(
  before: Page[],
  after: Page[],
  loaded: ReadonlySet<string>,
): string[] {
  const was = new Map(before.map((p) => [p.path, p.state]));
  const answered = after.filter(
    (p) => was.has(p.path) && was.get(p.path) !== p.state,
  );
  const newWave = after.some((p) => !was.has(p.path));
  if (answered.length === 0 && !newWave) return [];
  return after
    .filter(
      (p) => answered.includes(p) || (p.state === "waiting" && was.has(p.path)),
    )
    .map((p) => p.path)
    .filter((path) => loaded.has(path));
}

export type ReadPlan = { in: number } | { giveUp: true } | { stop: true };

export function nextRead(input: {
  now: number;
  /** When the page started waiting for a cancel's offers; null when it is not. */
  waitingSince: number | null;
  /** When a patient last answered on a page in the demo; null when nobody did. */
  followingSince: number | null;
  /** When the newest offer last changed while a wave was awaited; null when no wave is coming. */
  settlingSince: number | null;
  failed: boolean;
}): ReadPlan {
  const { now, waitingSince, followingSince, settlingSince, failed } = input;
  if (waitingSince !== null) {
    return now - waitingSince > GIVE_UP_MS
      ? { giveUp: true }
      : { in: WAITING_MS };
  }
  if (failed) return { in: BACK_OFF_MS };
  if (settlingSince !== null && now - settlingSince <= SETTLE_MS) {
    return { in: WAITING_MS };
  }
  if (followingSince !== null && now - followingSince <= FOLLOW_MS) {
    return { in: WAITING_MS };
  }
  return { stop: true };
}

/**
 * Which offered patients' pages may load now, in the demo's right pane: the shown one at once, the
 * rest one at a time in the background, so every switch is instant without six pages keeping the
 * server busy when the clinic moves elsewhere. A started page stays started.
 */
export function framesToLoad(
  order: readonly string[],
  shown: string,
  started: ReadonlySet<string>,
  loaded: ReadonlySet<string>,
): Set<string> {
  const next = new Set(started);
  next.add(shown);
  if ([...next].every((path) => loaded.has(path))) {
    const waiting = order.find((path) => !next.has(path));
    if (waiting) next.add(waiting);
  }
  return next;
}
