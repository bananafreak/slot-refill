import "server-only";
import type { Scenario } from "./report.ts";
import { CORE_SCENARIOS } from "./scenarios-core.ts";
import { FREED_SCENARIOS } from "./scenarios-freed.ts";
import { PATIENT_SCENARIOS } from "./scenarios-patients.ts";
import { WAVE_SCENARIOS } from "./scenarios-waves.ts";

// The scenarios (ticket 12): short stories of what can happen around a freed slot, each with what
// the spec and the glossary expect. All patients are invented; every appointment is a "Kontrola"
// in the one calendar unless a story says otherwise. The simulation starts on Monday 4 January
// 2027 at 7:00.

export const SCENARIOS: Scenario[] = [
  ...CORE_SCENARIOS,
  ...FREED_SCENARIOS,
  ...WAVE_SCENARIOS,
  ...PATIENT_SCENARIOS,
];
