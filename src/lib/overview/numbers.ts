import type { History } from "./history.ts";
import type { SlotRow } from "./trace.ts";

// The numbers on top of the overview (spec: Overview numbers): what the extension brought for the
// period, value first, then the burden on patients.

export type Numbers = {
  /**
   * How far chains moved the free time, from the cancelled slot to the last slot the chain freed,
   * in days to one decimal, averaged over chains of at least one move; null when there was none.
   */
  pushedOutDays: number | null;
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
  const chains = chainsOf(slots);
  return {
    pushedOutDays: chains.pushes.length
      ? oneDecimal(
          chains.pushes.reduce((a, b) => a + b, 0) / chains.pushes.length,
        )
      : null,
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
 * of at least one move pushed the free time from its first slot to the last link's start, wherever
 * that link ended. A slot the front desk refilled
 * without a move is no chain of ours.
 */
function chainsOf(slots: SlotRow[]) {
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
  const pushes: number[] = [];
  for (const first of slots.filter((s) => !linked.has(s))) {
    if (first.result.kind !== "moved") continue;
    // The last time the chain freed: a link's start, or a move's old time with no row of its own.
    let link: SlotRow | undefined = first;
    let lastFreed = first.start;
    while (link?.result.kind === "moved") {
      const from = link.result.from;
      link = linkFreedFrom(link);
      lastFreed = link ? link.start : from;
    }
    pushes.push((ms(lastFreed) - ms(first.start)) / DAY);
  }
  return { pushes };
}
