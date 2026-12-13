import "server-only";
import { type MedevioClient, MedevioError } from "../medevio/client.ts";
import {
  type OfferLinkConfig,
  offerUrl,
  signOfferLink,
} from "../offer-link.ts";
import { offerText } from "../planner/offer-message.ts";
import type { Step } from "../planner/snapshot.ts";

// The Medevio adapter's write side: carries out the planner's steps, a run's or a patient's
// choice's, in the order given and decides nothing. A failed step stops the rest of its request's
// steps (no tag for an offer that did not go out, none removed after a move that failed) but not
// other requests'; the next run or click picks up from what Medevio then shows.
//
// An offer nobody can receive (no app, no phone or e-mail on the patient's account) is still stored
// in the thread: Medevio answers 400 NO_RECIPIENT after storing it (seen 2026-12-13). It counts as
// sent, undelivered, and its tag and done-again steps follow; the patient page works from its link.

export type StepResult = {
  step: Step;
  outcome: "done" | "undelivered" | "failed" | "skipped";
  /** The Medevio error's code, e.g. CALENDAR_CAPACITY_EXCEEDED for a slot taken meanwhile. */
  code?: string;
  /** The Medevio error's code and message; it carries no key (the client redacts it). */
  error?: string;
};

const path = (requestId: string) =>
  `/patientRequests/${encodeURIComponent(requestId)}`;

export async function executeSteps(
  medevio: MedevioClient,
  steps: Step[],
  link: OfferLinkConfig,
  now: Date,
): Promise<StepResult[]> {
  const failed = new Set<string>();
  const results: StepResult[] = [];
  for (const step of steps) {
    if (failed.has(step.requestId)) {
      results.push({ step, outcome: "skipped" });
      continue;
    }
    try {
      await carryOut(medevio, step, link, now);
      results.push({ step, outcome: "done" });
    } catch (error) {
      const isMessage =
        step.kind === "send-offer" || step.kind === "send-message";
      if (isMessage && isNoRecipient(error)) {
        results.push({ step, outcome: "undelivered" });
        continue;
      }
      failed.add(step.requestId);
      results.push({
        step,
        outcome: "failed",
        code: error instanceof MedevioError ? error.code : undefined,
        error: errorText(error),
      });
    }
  }
  return results;
}

async function carryOut(
  medevio: MedevioClient,
  step: Step,
  link: OfferLinkConfig,
  now: Date,
): Promise<void> {
  switch (step.kind) {
    case "send-offer": {
      const token = signOfferLink(
        {
          requestId: step.requestId,
          appointmentStart: step.appointmentStart,
          sentAt: now,
        },
        link.secret,
      );
      const text = offerText({ ...step, link: offerUrl(link, token) });
      // A repeated id returns the first call's message and sends nothing. While an overlapping
      // run is still sending it, Medevio answers 409 DUPLICATE_KEY: that counts as failed here,
      // so this run adds no tag to an offer it cannot see; the other run tags its own.
      await medevio.post(`${path(step.requestId)}/messages`, {
        clientMessageId: step.clientMessageId,
        text,
      });
      return;
    }
    case "send-message":
      await medevio.post(`${path(step.requestId)}/messages`, {
        clientMessageId: step.clientMessageId,
        text: step.text,
      });
      return;
    case "move": {
      const { start, end, calendarId, windowId } = step.slot;
      // Moves as the clinic does in the calendar: the old reservation is cancelled and a new one
      // booked in one transaction. `rejectOverlap` refuses a slot taken meanwhile (400
      // CALENDAR_CAPACITY_EXCEEDED); a second move of the same original answers 409
      // RESERVATION_ALREADY_CANCELED (OpenAPI 1.0.46).
      await medevio.post(
        `/calendar/reservations/${encodeURIComponent(step.reservationId)}/reschedule-by-clinic`,
        {
          patientId: step.patientId,
          timeSlotInput: {
            start,
            end,
            calendarId,
            ...(windowId ? { windowId } : {}),
          },
          // The patient gets Medevio's usual message about the new time (spec: story 49).
          shouldSendNotification: true,
          note: step.note,
          rejectOverlap: true,
        },
      );
      return;
    }
    case "add-tag":
      await medevio.patch(path(step.requestId), { addTagIds: [step.tagId] });
      return;
    case "remove-tag":
      await medevio.patch(path(step.requestId), {
        removeTagIds: [step.tagId],
      });
      return;
    case "mark-done":
      await medevio.put(`${path(step.requestId)}/resolve`);
      return;
  }
}

const isNoRecipient = (error: unknown) =>
  error instanceof MedevioError && error.code === "NO_RECIPIENT";

function errorText(error: unknown): string {
  if (error instanceof MedevioError) return `${error.code}: ${error.message}`;
  return error instanceof Error ? error.message : "unknown error";
}
