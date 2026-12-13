import "server-only";
import type { MedevioClient } from "../medevio/client.ts";
import type { SkipReason } from "../planner/candidates.ts";
import type {
  FreedSlotSource,
  NotFreedReason,
} from "../planner/freed-slots.ts";
import { planRun } from "../planner/run.ts";
import type { RunConfig, Trigger } from "../planner/snapshot.ts";
import { formatPragueDateTime } from "../prague-time.ts";
import { readSnapshot } from "./read-snapshot.ts";

// What a run would do, without doing it: the freed slots it takes and each one's candidates in
// the order they would be offered, who this run would message, plus what it leaves and why. Reads only. For the clinic (behind
// its link) and for checking a run against the test clinic; it becomes the dry-run pilot later.
// It carries what the clinic reads: times, patient names, reasons, and the reservation ids that
// replay an announcement.

export type DryRun = {
  ranAt: string;
  trigger: Trigger;
  /** The stop switch is on: nothing would be sent. */
  stopped: boolean;
  freedSlots: {
    start: string;
    startPrague: string;
    source: FreedSlotSource;
    reservationIds: string[];
    waveSize: number;
    /** Patients offered this slot by earlier runs. */
    offeredBefore: number;
    candidates: {
      rank: number;
      patient: string;
      queue: boolean;
      interestAt: string | null;
      appointment: string | null;
      /** This run would send them an offer, or an earlier one did. */
      offer: "now" | "earlier" | null;
    }[];
    skipped: { patient: string; reason: SkipReason }[];
  }[];
  notFreed: {
    start: string;
    startPrague: string;
    /** Pass one to the dry run to play the webhook announcing it. */
    reservationIds: string[];
    reason: NotFreedReason;
  }[];
};

export async function dryRun(
  medevio: MedevioClient,
  config: RunConfig,
  trigger: Trigger,
  now: Date = new Date(),
): Promise<DryRun> {
  const snapshot = await readSnapshot(medevio, config, now);
  const plan = planRun(snapshot, trigger, config);
  return {
    ranAt: now.toISOString(),
    trigger,
    stopped: config.stopped,
    freedSlots: plan.freedSlots.map(({ slot, wave, candidates, skipped }) => ({
      start: slot.start,
      startPrague: formatPragueDateTime(slot.start),
      source: slot.source,
      reservationIds: slot.reservationIds,
      waveSize: wave.size,
      offeredBefore: wave.offeredBefore.length,
      candidates: candidates.map((candidate, index) => ({
        rank: index + 1,
        patient: candidate.patientName,
        queue: candidate.inQueue,
        interestAt: candidate.interestAt
          ? formatPragueDateTime(candidate.interestAt)
          : null,
        appointment: candidate.appointment
          ? formatPragueDateTime(candidate.appointment.start)
          : null,
        offer: wave.sending.includes(candidate)
          ? "now"
          : wave.offeredBefore.includes(candidate.patientId)
            ? "earlier"
            : null,
      })),
      skipped: skipped.map((skip) => ({
        patient: skip.patientName,
        reason: skip.reason,
      })),
    })),
    notFreed: plan.notFreed.map((left) => ({
      start: left.start,
      startPrague: formatPragueDateTime(left.start),
      reservationIds: left.reservationIds,
      reason: left.reason,
    })),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The sweep, or the cancellation a webhook would announce, by its reservation id. */
export function dryRunTrigger(
  reservationId: string | null | undefined,
): Trigger {
  if (!reservationId) return { kind: "sweep" };
  if (!UUID.test(reservationId)) {
    throw new Error("The reservation must be a reservation id (UUID)");
  }
  return { kind: "announced", reservationIds: [reservationId] };
}
