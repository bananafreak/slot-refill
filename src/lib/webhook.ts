import type { Trigger } from "./planner/snapshot.ts";

// The Medevio webhook's delivery, read into a run (ADR-003, ticket 08). Two clinic webhooks feed
// it: "Zrušení termínu požadavku" and "Změna termínu požadavku". Only a patient's own change starts
// a run; the clinic's (`…ByDoctor`, our moves included) is ignored. The shape is the one Medevio
// sent on 2026-12-13 (ticket 08, Live): `{ event, clinicId, timestamp, data: { patientRequestId,
// reservationId, changeType, originalStart, … } }`, no signature. A cancellation names the
// cancelled reservation. A change of time is read as the request's appointment at `originalStart`
// as well as `reservationId`, since which of the two reservations that id names is not known yet;
// only a cancelled one frees a slot.

/** The patient's own changes; each leaves their old time free. */
const PATIENT_CHANGES = [
  "reservationCancelledByPatient",
  "reservationChangedByPatient",
];

export type WebhookDelivery =
  | { run: true; changeType: string; trigger: Trigger }
  | { run: false; changeType: string | null; reason: IgnoreReason };

export type IgnoreReason = "not-the-patient" | "no-change-type" | "no-ids";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export function readWebhook(body: unknown): WebhookDelivery {
  const data = field(body, "data");
  const changeType = text(field(data, "changeType"));
  if (!changeType)
    return { run: false, changeType: null, reason: "no-change-type" };
  if (!PATIENT_CHANGES.includes(changeType)) {
    return { run: false, changeType, reason: "not-the-patient" };
  }
  const reservationId = id(field(data, "reservationId"));
  const requestId = id(field(data, "patientRequestId"));
  const originalStart = text(field(data, "originalStart"));
  const changedFrom =
    changeType === "reservationChangedByPatient" &&
    requestId &&
    originalStart &&
    TIME.test(originalStart)
      ? { requestId, start: originalStart }
      : undefined;
  if (!reservationId && !changedFrom) {
    return { run: false, changeType, reason: "no-ids" };
  }
  return {
    run: true,
    changeType,
    trigger: {
      kind: "announced",
      reservationIds: reservationId ? [reservationId] : [],
      ...(changedFrom ? { changedFrom } : {}),
    },
  };
}

const field = (value: unknown, key: string): unknown =>
  value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)[key]
    : undefined;
const text = (value: unknown) => (typeof value === "string" ? value : null);
const id = (value: unknown) => {
  const s = text(value);
  return s && UUID.test(s) ? s : null;
};

const EVENT_NAME = /^PatientRequest[A-Za-z]*$/;

/**
 * The delivery without its values, for the log: keys, the event name and `changeType` stay, ids,
 * times, text, numbers become their kind. Medevio does not document the payload; this is how its
 * shape gets recorded (ticket 08) without a patient's data reaching a log line.
 */
export function deliveryShape(value: unknown, key = "", depth = 0): unknown {
  if (value === null) return null;
  if (Array.isArray(value)) {
    return depth > 4
      ? "<list>"
      : value.map((item) => deliveryShape(item, key, depth + 1));
  }
  if (typeof value === "object") {
    if (depth > 4) return "<object>";
    return Object.fromEntries(
      Object.entries(value).map(([k, child]) => [
        k,
        deliveryShape(child, k, depth + 1),
      ]),
    );
  }
  if (typeof value !== "string") return `<${typeof value}>`;
  if (key === "changeType" || EVENT_NAME.test(value)) return value;
  if (UUID.test(value)) return "<id>";
  if (TIME.test(value)) return "<time>";
  return "<text>";
}
