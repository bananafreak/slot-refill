// The simulation's report in the terminal (ticket 12): every scenario against the fake Medevio,
// with what the spec expects, what happened and the timeline. Invented data only; no API call.
// `pnpm simulate` prints all; `pnpm simulate <id>` one scenario.
import { FAKE_ASSUMPTIONS } from "../src/lib/simulation/fake-medevio.ts";
import {
  GAP_LABEL,
  runScenario,
  VERDICT_LABEL,
} from "../src/lib/simulation/report.ts";
import { SCENARIOS } from "../src/lib/simulation/scenarios.ts";

const only = process.argv[2];
const scenarios = only ? SCENARIOS.filter((s) => s.id === only) : SCENARIOS;
if (scenarios.length === 0) {
  console.error(
    `No scenario "${only}". Known: ${SCENARIOS.map((s) => s.id).join(", ")}`,
  );
  process.exit(1);
}

const MARK = { match: "✓", mismatch: "✗", "known-gap": "~" } as const;
const counts = { match: 0, mismatch: 0, "known-gap": 0 };

for (const scenario of scenarios) {
  const result = await runScenario(scenario);
  counts[result.verdict]++;
  console.log(
    `\n${MARK[result.verdict]} ${result.title} [${result.id}]: ${VERDICT_LABEL[result.verdict]}`,
  );
  console.log(`  ${result.story}`);
  if (result.knownGap)
    console.log(
      `  Známá mezera (${GAP_LABEL[result.knownGap.kind]}): ${result.knownGap.text}`,
    );
  if (result.error) console.log(`  Chyba: ${result.error}`);
  for (const check of result.checks) {
    console.log(`  ${check.ok ? "✓" : "✗"} ${check.expected}`);
    if (!check.ok) console.log(`      skutečnost: ${check.actual}`);
  }
  console.log("  Průběh:");
  for (const line of result.timeline)
    console.log(`    ${line.at.padEnd(17)} ${line.text}`);
}

console.log(
  `\nShoda ${counts.match}, neshoda ${counts.mismatch}, známá mezera ${counts["known-gap"]}.`,
);
console.log("\nPředpoklady falešného Medevio nad rámec OpenAPI a spec:");
for (const assumption of FAKE_ASSUMPTIONS) console.log(`  - ${assumption}`);
if (counts.mismatch > 0) process.exitCode = 1;
