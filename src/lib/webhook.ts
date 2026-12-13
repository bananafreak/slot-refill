import type { Trigger } from "./planner/snapshot.ts";

// The Medevio webhook's delivery, read into a run (ADR-003, ticket 08). Two clinic webhooks feed
// it: "Zrušení termínu požadavku" and "Změna termínu požadavku". Only a patient's own change starts
// a run; the clinic's (`…ByDoctor`, our moves included) is ignored. Medevio documents the
// `changeType` values but not the payload, so the reader looks for one `changeType` anywhere in the
// body and for reservation ids under the names the API uses (`reservationId`, `reservation.id`,
// `previousReservationId`, `previousReservation.id`). A cancellation announces the reservation it
// cancelled, a change of time only the old one; never the one a cancelled reservation replaced,
// which the clinic may have moved. A body that fits none of this runs nothing: losing a slot is the
// smaller harm (ADR-003), and the logged shape shows what to read instead.

/** The patient's own changes, and which reservation each leaves free. */
const PATIENT_CHANGES: Record<string, "current" | "previous"> = {
  reservationCancelledByPatient: "current",
  reservationChangedByPatient: "previous",
};

export type WebhookDelivery =
  | { run: true; changeType: string; trigger: Trigger }
  | { run: false; changeType: string | null; reason: IgnoreReason };

export type IgnoreReason = "not-the-patient" | "no-change-type" | "no-ids";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readWebhook(body: unknown): WebhookDelivery {
  const changeTypes = new Set<string>();
  const ids = { current: new Set<string>(), previous: new Set<string>() };
  walk(body, [], (path, value) => {
    if (typeof value !== "string") return;
    const key = path.at(-1);
    if (key === "changeType") changeTypes.add(value);
    else if (UUID.test(value)) {
      const named = reservationNamed(path);
      if (named) ids[named].add(value);
    }
  });
  const changeType = changeTypes.size === 1 ? [...changeTypes][0] : undefined;
  if (!changeType)
    return { run: false, changeType: null, reason: "no-change-type" };
  const freed = PATIENT_CHANGES[changeType];
  if (!freed) return { run: false, changeType, reason: "not-the-patient" };
  if (ids[freed].size === 0)
    return { run: false, changeType, reason: "no-ids" };
  return {
    run: true,
    changeType,
    trigger: { kind: "announced", reservationIds: [...ids[freed]] },
  };
}

/** Which reservation an id at this key path names, if any: one "previous" on the path at most. */
function reservationNamed(path: string[]): "current" | "previous" | null {
  const key = path.at(-1);
  const parent = path.at(-2);
  const previous = path.filter((k) => /^previous/i.test(k)).length;
  if (key === "reservationId" || (key === "id" && parent === "reservation")) {
    return previous === 0 ? "current" : null;
  }
  if (
    key === "previousReservationId" ||
    (key === "id" && parent === "previousReservation")
  ) {
    return previous === 1 ? "previous" : null;
  }
  return null;
}

/** Visits every key path and value a few levels deep; a delivery is small and flat. */
function walk(
  value: unknown,
  path: string[],
  visit: (path: string[], value: unknown) => void,
): void {
  if (path.length > 5 || value === null || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    visit([...path, key], child);
    walk(child, [...path, key], visit);
  }
}

const EVENT_NAME = /^PatientRequest[A-Za-z]*$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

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
