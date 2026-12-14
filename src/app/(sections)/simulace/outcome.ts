import "server-only";
import {
  GAP_LABEL,
  type ScenarioResult,
  VERDICT_LABEL,
} from "@/lib/simulation/report";

// What the browser gets of one scenario's result: only what the page shows, labels already in
// Czech, so the page's script needs nothing of the simulation's code.

export type ScenarioOutcome = {
  index: number;
  verdict: ScenarioResult["verdict"];
  verdictLabel: string;
  gap?: { bug: boolean; label: string; text: string };
  error?: string;
  checks: ScenarioResult["checks"];
  timeline: ScenarioResult["timeline"];
};

export function toOutcome(
  index: number,
  result: ScenarioResult,
): ScenarioOutcome {
  return {
    index,
    verdict: result.verdict,
    verdictLabel: VERDICT_LABEL[result.verdict],
    ...(result.knownGap
      ? {
          gap: {
            bug: result.knownGap.kind === "bug",
            label: GAP_LABEL[result.knownGap.kind],
            text: result.knownGap.text,
          },
        }
      : {}),
    ...(result.error ? { error: result.error } : {}),
    checks: result.checks,
    timeline: result.timeline,
  };
}
