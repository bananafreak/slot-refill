import { formatPragueDateTime, formatPragueSlot } from "../prague-time.ts";
import type { Message } from "./snapshot.ts";

// What the extension's own writes leave in Medevio, so a later run can read its history back
// without a database (ADR-004). The writers (tickets 05, 06) build their text from these.

/**
 * Opens the internal note on a reservation our move created (ticket 06 appends "; nabídnuto N,
 * pozdě M"). Medevio replaces the note on a move, so ours is appended to the existing one, and a
 * reservation moved twice carries both marks.
 */
export const movedFromNote = (oldStart: string) =>
  `přesunuto z termínu ${formatPragueDateTime(oldStart)}`;

/**
 * The note on the reservation our move creates: the clinic's own note stays first, our mark goes
 * on a line of its own, then how many patients were offered the slot and how many came late.
 */
export function moveNote(
  existing: string | null,
  move: { from: string; offered: number; late: number },
): string {
  const ours = `${movedFromNote(move.from)}; nabídnuto ${move.offered}, pozdě ${move.late}`;
  return existing?.trim() ? `${existing.trim()}\n${ours}` : ours;
}

/** True when this note says our move freed the time starting at `start`. */
export function noteMarksMoveFrom(note: string | null, start: string): boolean {
  if (!note) return false;
  const mark = movedFromNote(start);
  const at = note.indexOf(mark);
  // "10:00" must not match inside "10:005"; the mark ends the note or a clause.
  return at >= 0 && !/\d/.test(note.charAt(at + mark.length));
}

/**
 * Which of `starts` our newest move came from: a reservation moved twice carries both marks, the
 * newest last. Null when the note marks none of them.
 */
export function newestMoveFrom(
  note: string | null,
  starts: string[],
): string | null {
  let newest: { start: string; at: number } | null = null;
  for (const start of starts) {
    if (!note || !noteMarksMoveFrom(note, start)) continue;
    const at = note.lastIndexOf(movedFromNote(start));
    if (!newest || at > newest.at) newest = { start, at };
  }
  return newest?.start ?? null;
}

/**
 * The words that put a patient in the queue, in our late-acceptance and "Chci být v pořadí"
 * messages (ticket 06). Its time is the patient's place in the queue, since Medevio keeps no time
 * for a tag (ADR-002).
 */
export const QUEUE_MESSAGE_MARK = "Jste v pořadí";

/** Our queue message: sent through the API by the clinic's key, not typed in the app. */
export const isQueueMessage = (message: Message) =>
  message.senderType === "STAFF" &&
  message.origin === "API" &&
  message.text.includes(QUEUE_MESSAGE_MARK);

/** The late-acceptance message: it names the slot, so the trace counts late accepts per slot. */
export const queueText = (slotStart: string) =>
  `Termín ${formatPragueSlot(slotStart)} už je obsazený. ${QUEUE_MESSAGE_MARK} na další uvolněný termín.`;

/** "Chci být v pořadí" from an expired link: the patient joins the queue, the appointment stays. */
export const JOIN_QUEUE_TEXT = `${QUEUE_MESSAGE_MARK} na další uvolněný termín. Váš současný termín zůstává.`;

/** Our "Chci být v pořadí" confirmation from an expired link. */
export const isJoinQueueMessage = (message: Message) =>
  isQueueMessage(message) && message.text.startsWith(JOIN_QUEUE_TEXT);

/** True when this is our late-acceptance message for the slot starting at `slotStart`. */
export const isQueueMessageFor = (message: Message, slotStart: string) =>
  isQueueMessage(message) &&
  message.text.startsWith(queueText(slotStart)) &&
  // The text names no year: the message comes before the slot.
  Date.parse(message.createdAt) < Date.parse(slotStart);

/** The confirmation of "Nechci", and the decline's only trace (ADR-004). */
export const DECLINE_TEXT =
  "Rozumíme, tento termín vám nedržíme. Další nabídky vám rádi pošleme.";

/** Our decline confirmation, sent through the API by the clinic's key. */
export const isDeclineMessage = (message: Message) =>
  message.senderType === "STAFF" &&
  message.origin === "API" &&
  message.text.startsWith(DECLINE_TEXT);
