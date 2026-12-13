import type { Message } from "../planner/snapshot.ts";

// The trace's shapes: a freed slot's row and its steps, shared by the builder, the answers placed
// under the rows, and the numbers.

export type StepKind =
  | "cancelled"
  | "freed-by-move"
  | "offered"
  | "declined"
  | "late"
  | "queued"
  | "opted-out"
  | "moved"
  | "refilled";

export type TraceStep = {
  /** Null for an opt-out: its tag keeps no time; it follows the patient's last offer. */
  at: string | null;
  kind: StepKind;
  patient: string | null;
  /** A move's old start. */
  from?: string;
};

export type SlotResult =
  /** Our move took it: whose appointment and from when. */
  | {
      kind: "moved";
      patient: string | null;
      /** Counts patients moved earlier; never shown. */
      patientId: string;
      from: string;
      at: string;
      afterMinutes: number;
    }
  /** Booked another way, by the front desk or the patient app. */
  | {
      kind: "refilled";
      patient: string | null;
      at: string;
      afterMinutes: number;
    }
  /** Still free and ahead: the current wave runs. */
  | { kind: "open" }
  /** Its start passed with nobody in it. */
  | { kind: "passed" };

export type SlotRow = {
  calendarId: string;
  start: string;
  end: string;
  freedAt: string;
  /** Who cancelled it, or whose move freed it. */
  freedBy: { kind: "cancel" | "move"; patient: string | null };
  /** Patients offered this slot. */
  offered: number;
  result: SlotResult;
  /** Patients who accepted after someone else took it. */
  late: number;
  steps: TraceStep[];
};

export const ms = (iso: string) => Date.parse(iso);

/** A row while it is built: steps carry their place in time. */
export type Draft = Omit<SlotRow, "steps"> & {
  steps: { step: TraceStep; order: number }[];
  /** Our offer of this freeing: its time, sent before the same time was freed again. */
  isOffer: (m: Message) => boolean;
};

/** A step at its own time. */
export const stepAt = (s: TraceStep & { at: string }) => ({
  step: s,
  order: ms(s.at),
});
