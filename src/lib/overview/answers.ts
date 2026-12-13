import { isDeclineMessage, isJoinQueueMessage } from "../planner/marks.ts";
import { isOfferOf } from "../planner/offer-message.ts";
import type { PatientRequest } from "../planner/snapshot.ts";
import type { History } from "./history.ts";
import { type Draft, ms, stepAt } from "./trace.ts";

// The patients' answers in the trace: a decline, a queue join and an opt-out name no slot, so each
// goes under the offer it answers (ADR-004).

/**
 * A decline and a queue join follow the request's last offer before them, an opt-out the patient's
 * last offer of all; its tag keeps no time. Returns the patients who opted out after an offer.
 */
export function placeAnswers(drafts: Draft[], history: History): Set<string> {
  const optedOut = new Set<string>();
  const lastOfferTo = (request: PatientRequest, before: number) =>
    drafts
      .flatMap((d) =>
        request.messages
          .filter((m) => isOfferOf(m, d.start) && ms(m.createdAt) <= before)
          .map((m) => ({ draft: d, at: ms(m.createdAt) })),
      )
      .sort((a, b) => b.at - a.at)[0];
  for (const request of history.requests) {
    for (const message of request.messages) {
      const kind = isDeclineMessage(message)
        ? "declined"
        : isJoinQueueMessage(message)
          ? "queued"
          : null;
      if (!kind) continue;
      lastOfferTo(request, ms(message.createdAt))?.draft.steps.push(
        stepAt({ at: message.createdAt, kind, patient: request.patientName }),
      );
    }
    if (!request.tagIds.includes(history.tags.optOut)) continue;
    const last = lastOfferTo(request, Number.POSITIVE_INFINITY);
    if (!last) continue;
    optedOut.add(request.patientId);
    last.draft.steps.push({
      step: { at: null, kind: "opted-out", patient: request.patientName },
      // Right after the offer it answers.
      order: last.at + 1,
    });
  }
  return optedOut;
}
