"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { offerLinkConfigFromEnv, readOfferLink } from "@/lib/offer-link";
import type { Choice } from "@/lib/planner/choice";
import { formatPragueSlot } from "@/lib/prague-time";
import type { ChoiceRun } from "@/lib/run/choice-run";
import { chooseOnOffer, offerFreedSlot } from "@/lib/run/offer-page";
import { runConfigFromEnv } from "@/lib/run-config";

// A patient's click on the offer page. The signed link is checked again on every click; the form
// carries only which button and which slot, and the planner checks that slot against the clinic.

export type ChoiceState = { notice: string | null };

const NOT_VALID = "Tento odkaz neplatí.";
const FAILED =
  "Teď se to nepovedlo. Váš termín zůstává, zkuste to prosím za chvíli.";

export async function choose(
  token: string,
  _previous: ChoiceState,
  form: FormData,
): Promise<ChoiceState> {
  const linkConfig = offerLinkConfigFromEnv();
  const link = readOfferLink(token, linkConfig.secret, new Date());
  if (!link) return { notice: NOT_VALID };
  const choice = choiceFrom(form);
  if (!choice) return { notice: null };
  try {
    const medevio = createMedevioClient(medevioConfigFromEnv());
    const config = runConfigFromEnv();
    const run = await chooseOnOffer(medevio, config, link, choice, linkConfig);
    const freed = run.freedReservationId;
    if (freed) {
      // The chain goes on after the patient has their answer.
      after(() =>
        offerFreedSlot(medevio, config, linkConfig, freed).catch((error) =>
          console.error("Offer page: chain run failed:", messageOf(error)),
        ),
      );
    }
    logFailures(run);
    refresh();
    return { notice: noticeFor(run, choice) };
  } catch (error) {
    console.error("Offer page: choice failed:", messageOf(error));
    return { notice: FAILED };
  }
}

function choiceFrom(form: FormData): Choice | null {
  switch (form.get("choice")) {
    case "accept": {
      const slot = form.get("slot");
      if (typeof slot !== "string" || Number.isNaN(Date.parse(slot))) {
        return null;
      }
      return { kind: "accept", slotStart: slot };
    }
    case "decline":
      return { kind: "decline" };
    case "opt-out":
      return { kind: "opt-out" };
    default:
      return null;
  }
}

/** What the click changed, when the page itself does not say it. */
function noticeFor(run: ChoiceRun, choice: Choice): string | null {
  switch (run.outcome) {
    case "moved":
      return choice.kind === "accept"
        ? `Hotovo, váš nový termín je ${formatPragueSlot(choice.slotStart)}.`
        : null;
    case "unavailable":
      return "Tento termín už není volný. Váš termín zůstává.";
    case "stopped":
      return "Nabídky jsou teď pozastavené, váš termín zůstává.";
    case "expired":
      return "Nabídka vypršela. Váš termín zůstává.";
    case "needs-booking":
      return "Nový termín vám přes tento odkaz zatím zarezervovat neumíme. Ozvěte se prosím klinice.";
    case "failed":
      return FAILED;
    case "unknown":
      return NOT_VALID;
    case "gone":
      return "Nabídka už neplatí.";
    default:
      // Queued, declined, opted out, settled and gone: the page shows it.
      return null;
  }
}

/** Medevio's error code and message; they carry no key (the client redacts it). */
function logFailures(run: ChoiceRun) {
  for (const result of run.results) {
    if (result.outcome === "failed") {
      console.error(`Offer page: ${result.step.kind} failed:`, result.error);
    }
  }
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "unknown error";
