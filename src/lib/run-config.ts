import type { RunConfig } from "./planner/snapshot.ts";
import { parsePragueTime } from "./prague-time.ts";

// The run's configuration from environment variables (spec: Configuration; .env.example). A run
// without a switch-on date or eligible types refuses to start rather than offer old cancellations.

type Env = Record<string, string | undefined>;

export function runConfigFromEnv(env: Env = process.env): RunConfig {
  const eligibleTypeIds = (env.ELIGIBLE_REQUEST_TYPE_IDS ?? "")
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
  return { eligibleTypeIds, activeSince, minLeadHours: minLeadHours(env) };
}

/** MIN_LEAD_HOURS, 3 when unset. */
export function minLeadHours(env: Env = process.env): number {
  const hours = Number(env.MIN_LEAD_HOURS?.trim() || 3);
  if (!Number.isFinite(hours) || hours < 0) {
    throw new Error("MIN_LEAD_HOURS must be a number of hours");
  }
  return hours;
}
