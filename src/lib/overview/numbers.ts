import type { History } from "./history.ts";
import type { SlotRow } from "./trace.ts";

// The numbers on top of the overview (spec: Overview numbers): what the extension brought for the
// period, value first, then the burden on patients.

export type Numbers = {
  /** Surgery minutes of chains refilled for good: each chain's first slot, once. */
  recoveredMinutes: number;
  /** Chains whose last freed slot is still free and ahead. */
  chainsInProgress: number;
  freed: number;
  refilled: number;
  /** From freed to refilled, over refilled slots; null when none was. */
  averageRefillMinutes: number | null;
  /** Patients our moves brought earlier. */
  moved: number;
  /** Old start minus new start, summed over moves, in days to one decimal. */
  daysGained: number;
  /** Our messages to patients in the period: offers, confirmations, queue messages. */
  messages: number;
  messagesPerMove: number | null;
  late: number;
  /** Patients offered a slot in the period who asked for no more offers. */
  optOuts: number;
};

const ms = (iso: string) => Date.parse(iso);
const DAY = 24 * 60 * 60_000;
const oneDecimal = (n: number) => Math.round(n * 10) / 10;

export function countNumbers(
  slots: SlotRow[],
  history: History,
  optedOut: Set<string>,
): Numbers {
  const refilled = slots.filter(
    (s) => s.result.kind === "moved" || s.result.kind === "refilled",
  );
  const moves = slots.flatMap((s) =>
    s.result.kind === "moved"
      ? [{ to: s.start, from: s.result.from, patientId: s.result.patientId }]
      : [],
  );
  const waits = refilled.flatMap((s) =>
    s.result.kind === "moved" || s.result.kind === "refilled"
      ? [s.result.afterMinutes]
      : [],
  );
  const messages = history.requests
    .flatMap((r) => r.messages)
    .filter(
      (m) =>
        m.senderType === "STAFF" &&
        m.origin === "API" &&
        ms(m.createdAt) >= history.since.getTime() &&
        ms(m.createdAt) <= history.now.getTime(),
    ).length;
  const chains = chainsOf(slots, history.now);
  return {
    recoveredMinutes: chains.recoveredMinutes,
    chainsInProgress: chains.inProgress,
    freed: slots.length,
    refilled: refilled.length,
    averageRefillMinutes: waits.length
      ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length)
      : null,
    moved: new Set(moves.map((m) => m.patientId)).size,
    daysGained: oneDecimal(
      moves.reduce((sum, m) => sum + (ms(m.from) - ms(m.to)) / DAY, 0),
    ),
    messages,
    messagesPerMove: moves.length ? oneDecimal(messages / moves.length) : null,
    late: slots.reduce((sum, s) => sum + s.late, 0),
    optOuts: optedOut.size,
  };
}

/**
 * Follows each chain from its first slot: a move frees the mover's old time, the next link. A chain
 * of at least one move recovers its first slot's minutes when the link it ends on was refilled; it
 * is in progress while that link is free and ahead; a link that passed empty means the time only
 * moved. A slot the front desk refilled without a move is no chain of ours.
 */
function chainsOf(slots: SlotRow[], now: Date) {
  // The link a move freed: its old time, freed at the move itself. The same time may be freed by
  // a move more than once; the freeing closest to this move is the one it made.
  const linkFreedFrom = ({ result, calendarId }: SlotRow) => {
    if (result.kind !== "moved") return undefined;
    const distance = (s: SlotRow) => Math.abs(ms(s.freedAt) - ms(result.at));
    return slots
      .filter(
        (s) =>
          s.freedBy.kind === "move" &&
          s.calendarId === calendarId &&
          ms(s.start) === ms(result.from),
      )
      .sort((a, b) => distance(a) - distance(b))[0];
  };
  const linked = new Set(
    slots.map(linkFreedFrom).filter((s): s is SlotRow => !!s),
  );
  let recoveredMinutes = 0;
  let inProgress = 0;
  for (const first of slots.filter((s) => !linked.has(s))) {
    let link = first;
    let end: "refilled" | "ahead" | "passed" | null = null;
    while (!end) {
      const result = link.result;
      if (result.kind === "moved") {
        const next = linkFreedFrom(link);
        if (next) link = next;
        else end = ms(result.from) > now.getTime() ? "ahead" : "passed";
      } else if (result.kind === "refilled") end = "refilled";
      else end = result.kind === "open" ? "ahead" : "passed";
    }
    if (end === "refilled" && first.result.kind === "moved") {
      recoveredMinutes += (ms(first.end) - ms(first.start)) / 60_000;
    }
    if (end === "ahead") inProgress++;
  }
  return { recoveredMinutes, inProgress };
}
