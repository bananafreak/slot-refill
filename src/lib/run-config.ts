import { readChoice } from "./eligible-choice.ts";
import { medevioConfigFromEnv } from "./medevio/client.ts";
import type { RunConfig } from "./planner/snapshot.ts";
import { parsePragueTime } from "./prague-time.ts";

// The run's configuration from environment variables (spec: Configuration; .env.example). A run
// without a switch-on date or eligible types refuses to start rather than offer old cancellations.

type Env = Record<string, string | undefined>;

/**
 * What every run and page uses: the environment, with the clinic's saved choice of eligible
 * request types in place of ELIGIBLE_REQUEST_TYPE_IDS when there is one (ticket 13, ADR-008).
 */
export async function runConfig(env: Env = process.env): Promise<RunConfig> {
  const saved = await readChoice(medevioConfigFromEnv(env).clinicSlug, env);
  return runConfigFromEnv(env, saved?.typeIds ?? null);
}

/** The environment's configuration; `savedTypeIds`, when given, replaces the variable's types. */
export function runConfigFromEnv(
  env: Env = process.env,
  savedTypeIds: readonly string[] | null = null,
): RunConfig {
  const eligibleTypeIds = savedTypeIds
    ? [...savedTypeIds]
    : (env.ELIGIBLE_REQUEST_TYPE_IDS ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
  if (eligibleTypeIds.length === 0) {
    throw new Error(
      "Set ELIGIBLE_REQUEST_TYPE_IDS: the request types that may be moved earlier",
    );
  }
  const activeSince = parsePragueTime(env.ACTIVE_SINCE ?? "");
  if (!activeSince) {
    throw new Error(
      "Set ACTIVE_SINCE to the switch-on time (ISO 8601, Prague time without an offset)",
    );
  }
  return {
    eligibleTypeIds,
    activeSince,
    minLeadHours: minLeadHours(env),
    stopped: stopped(env),
    waves: {
      size: wholeNumber(env, "WAVE_SIZE", 3, 1),
      urgentSize: wholeNumber(env, "WAVE_SIZE_URGENT", 5, 1),
      urgentHours: wholeNumber(env, "URGENT_HOURS", 48, 0),
    },
  };
}

/** STOPPED: "true" or "false" (unset is false); anything else stops the run from starting. */
function stopped(env: Env): boolean {
  const value = env.STOPPED?.trim().toLowerCase() || "false";
  if (value !== "true" && value !== "false") {
    throw new Error('STOPPED must be "true" or "false"');
  }
  return value === "true";
}

/** A whole number of at least `min`, `fallback` when unset. */
function wholeNumber(
  env: Env,
  name: string,
  fallback: number,
  min: number,
): number {
  const value = Number(env[name]?.trim() || fallback);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be a whole number, at least ${min}`);
  }
  return value;
}

/** MIN_LEAD_HOURS, 3 when unset. */
export function minLeadHours(env: Env = process.env): number {
  const hours = Number(env.MIN_LEAD_HOURS?.trim() || 3);
  if (!Number.isFinite(hours) || hours < 0) {
    throw new Error("MIN_LEAD_HOURS must be a number of hours");
  }
  return hours;
}
