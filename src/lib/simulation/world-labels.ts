import type { Choice } from "../planner/choice.ts";
import type { ChoiceRun } from "../run/choice-run.ts";
import type { OfferPage } from "../run/offer-page.ts";

// What the world's notes call a patient's click, its outcome and the offer page they see, in Czech.

export const OUTCOME_LABEL: Record<ChoiceRun["outcome"], string> = {
  moved: "přesunuto",
  settled: "hotovo",
  gone: "termín, pro který nabídka platila, už nemá",
  queued: "obsazeno, je v pořadí",
  unavailable: "termín není volný",
  stopped: "nabídky jsou zastavené",
  expired: "nabídka vypršela",
  declined: "odmítnuto",
  "opted-out": "odhlášeno z nabídek",
  failed: "nepovedlo se",
  unknown: "odkaz neplatí",
};

export const VIEW_LABEL: Record<Exclude<OfferPage["kind"], "open">, string> = {
  settled: "hotovo",
  gone: "nabídka už neplatí",
  declined: "odmítnuto",
  "opted-out": "odhlášeno",
  expired: "nabídka vypršela",
  unknown: "odkaz neplatí",
};

export const CHOICE_LABEL: Record<Choice["kind"], string> = {
  accept: "Chci tento termín",
  decline: "Ponechat původní termín",
  "opt-out": "Neposílat další nabídky",
  "join-queue": "Chci být v pořadí",
};
