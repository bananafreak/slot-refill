import "server-only";
import { runScenario, type ScenarioResult } from "@/lib/simulation/report";
import { SCENARIOS } from "@/lib/simulation/scenarios";

// The scenarios' results, run once per server process and kept: they depend only on the code, and
// a change of code reloads this module. The first request gets them one by one as they finish;
// every later one has them at once.

let results: Promise<ScenarioResult>[] | undefined;

function run(): Promise<ScenarioResult>[] {
  const all: Promise<ScenarioResult>[] = [];
  SCENARIOS.forEach((scenario, index) => {
    const before = all[index - 1] ?? Promise.resolve();
    all.push(
      before.then(async () => {
        // The fake Medevio answers in microtasks, so a scenario never lets the event loop turn:
        // yield before each one, or the results finished so far cannot go out.
        await new Promise((resolve) => setImmediate(resolve));
        return runScenario(scenario);
      }),
    );
  });
  return all;
}

export function resultAt(index: number): Promise<ScenarioResult> {
  results ??= run();
  const result = results[index];
  if (!result) throw new Error(`No scenario ${index}`);
  return result;
}
