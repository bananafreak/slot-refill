import { formatPragueDay, formatPragueSlot } from "../prague-time.ts";
import { WINDOW_DAYS } from "./freed-slots.ts";
import type { Message, PatientRequest, Snapshot } from "./snapshot.ts";

// The offer as the patient reads it (brief: Text nabídky; spec: Patient copy), and how a later run
// finds it again in the thread: Medevio does not return our `clientMessageId`, so the slot the
// offer names is the record of who was offered what (ADR-004).

const OFFER_OPENING = "Dobrý den, uvolnil se dřívější termín";

export function offerText(offer: {
  slotStart: string;
  appointmentStart: string | null;
  link: string;
}): string {
  const current = offer.appointmentStart
    ? ` (váš současný termín je ${formatPragueDay(offer.appointmentStart)})`
    : "";
  const keeps = offer.appointmentStart
    ? " Když odmítnete nebo nic neuděláte, váš současný termín zůstává."
    : "";
  return (
    `${OFFER_OPENING} ${formatPragueSlot(offer.slotStart)}${current}. ` +
    `Vyberte si zde:\n${offer.link}\n` +
    `Termín dostane ten, kdo potvrdí první.${keeps} ` +
    "Na zprávu neodpovídejte, volbu udělejte v odkazu."
  );
}

const DAY = 24 * 60 * 60_000;

/**
 * True when this message is our offer of the slot starting at `start`. The text names the day
 * without a year, so the offer must also come before the slot and within the window that offers
 * it; a slot at the same time in another calendar counts as the same offer.
 */
export function isOfferOf(message: Message, start: string): boolean {
  if (!isOffer(message)) return false;
  const named = `${OFFER_OPENING} ${formatPragueSlot(start)}`;
  if (!message.text.includes(named)) return false;
  const ahead = Date.parse(start) - Date.parse(message.createdAt);
  return ahead > 0 && ahead <= (WINDOW_DAYS + 1) * DAY;
}

/**
 * Patients whose thread holds our offer of the slot starting at `start`, whatever happened since;
 * with `since`, only offers sent from then on (the time's current freeing).
 */
export function patientsOffered(
  snapshot: Snapshot,
  start: string,
  since?: string,
): string[] {
  const from = since ? Date.parse(since) : Number.NEGATIVE_INFINITY;
  const offered = snapshot.requests.filter((request) =>
    request.messages.some(
      (message) =>
        isOfferOf(message, start) && Date.parse(message.createdAt) >= from,
    ),
  );
  return [...new Set(offered.map((request) => request.patientId))];
}

/** When the slot starting at `start` was last offered from `since` on: its last wave, or null. */
export function lastWaveAt(
  snapshot: Snapshot,
  start: string,
  since?: string,
): number | null {
  const from = since ? Date.parse(since) : Number.NEGATIVE_INFINITY;
  const sent = snapshot.requests
    .flatMap((request) => request.messages)
    .filter((message) => isOfferOf(message, start))
    .map((message) => Date.parse(message.createdAt))
    .filter((time) => time >= from);
  return sent.length ? Math.max(...sent) : null;
}

/** Our offer, of any slot: sent through the API by the clinic's key, not typed in the app. */
export const isOffer = (message: Message) =>
  message.senderType === "STAFF" &&
  message.origin === "API" &&
  message.text.startsWith(OFFER_OPENING);

/** When this request was last sent our offer, or null. */
export function lastOfferAt(request: PatientRequest): string | null {
  const sent = request.messages
    .filter(isOffer)
    .map((m) => Date.parse(m.createdAt));
  return sent.length ? new Date(Math.max(...sent)).toISOString() : null;
}
