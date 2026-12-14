import { describe, expect, it } from "vitest";
import { runScenario } from "./report.ts";
import { SCENARIOS } from "./scenarios.ts";

// Every scenario is a test (ticket 12): it passes when what happened matches what the spec
// expects. A known gap stays visible as one; it is not skipped.

describe("simulation scenarios", () => {
  it.each(
    SCENARIOS.map((s) => [s.title, s] as const),
  )("%s", async (_, scenario) => {
    const result = await runScenario(scenario);
    const mismatches = result.checks.filter((check) => !check.ok);
    expect(result.error).toBeUndefined();
    if (scenario.knownGap) {
      expect(result.verdict).toBe("known-gap");
      return;
    }
    expect(mismatches).toEqual([]);
    expect(result.verdict).toBe("match");
  });
});
