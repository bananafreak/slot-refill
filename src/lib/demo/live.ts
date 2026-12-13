import type { Demo } from "./demo.ts";

// How the live demo (ticket 10) re-reads the clinic by itself. Pure: the client component only
// runs the timer this decides.

/** Reading while someone uses the page; a patient's click shows up within this. */
const CALM_MS = 6_000;
/** Reading while a cancel's offers are awaited. */
const WAITING_MS = 2_000;
/** Medevio's webhook and the run take seconds; past this the wait ends. */
const GIVE_UP_MS = 30_000;
/** Nobody touched the page this long: stop reading the clinic until they do. */
const IDLE_MS = 5 * 60_000;
/** After a failed read, so a Medevio outage or rate limit is not hammered. */
const BACK_OFF_MS = 20_000;

/**
 * `arrival`: the newest offer sent, what a cancel waits for (an old link expiring does not count).
 * `pages`: every offer and where it stands; the open patient pages reload when it changes.
 */
export function demoVersion(demo: Demo): { arrival: string; pages: string } {
  const newest = demo.offers.reduce(
    (latest, o) => (o.sentAt > latest ? o.sentAt : latest),
    "",
  );
  return {
    arrival: newest,
    pages: demo.offers.map((o) => `${o.path}:${o.state}`).join(","),
  };
}

export type ReadPlan = { in: number } | { giveUp: true } | { idle: true };

export function nextRead(input: {
  now: number;
  /** When the page started waiting for a cancel's offers; null when it is not. */
  waitingSince: number | null;
  lastActivity: number;
  failed: boolean;
}): ReadPlan {
  const { now, waitingSince, lastActivity, failed } = input;
  if (waitingSince !== null) {
    return now - waitingSince > GIVE_UP_MS
      ? { giveUp: true }
      : { in: WAITING_MS };
  }
  if (now - lastActivity > IDLE_MS) return { idle: true };
  return { in: failed ? BACK_OFF_MS : CALM_MS };
}
