import { formatPragueDateTime } from "../prague-time.ts";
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

/** True when this note says our move freed the time starting at `start`. */
export function noteMarksMoveFrom(note: string | null, start: string): boolean {
  if (!note) return false;
  const mark = movedFromNote(start);
  const at = note.indexOf(mark);
  // "10:00" must not match inside "10:005"; the mark ends the note or a clause.
  return at >= 0 && !/\d/.test(note.charAt(at + mark.length));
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
