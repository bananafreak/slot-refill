import { describe, expect, it } from "vitest";
import { offerText } from "./offer-message.ts";
import { planRun } from "./run.ts";
import type { Message, RunConfig, Snapshot, Trigger } from "./snapshot.ts";
import {
  at,
  CONFIG,
  cancelled,
  openSlot,
  request,
  snapshot,
  TAGS,
} from "./test-clinic.ts";

// The next wave (ticket 05, second pass): while a freed slot stays free, another wave goes an hour
// after the last one, or after half the time then left to the slot if that is sooner.

/** A freed slot on Thursday, three days ahead: waves of 3. */
const SLOT = at("2026-12-17T10:00");
/** Candidates with later appointments; the latest ranks first. */
const PATIENTS = [
  ["Petr", "2027-02-01T10:00"],
  ["Jana", "2027-01-25T10:00"],
  ["Martin", "2027-01-18T10:00"],
  ["Alena", "2027-01-11T10:00"],
  ["Tomas", "2027-01-04T10:00"],
  ["Lucie", "2026-12-28T10:00"],
  ["Karel", "2026-12-21T10:00"],
] as const;

const offerOf = (slotStart: string, sentAt: string): Message => ({
  createdAt: sentAt,
  senderType: "STAFF",
  origin: "API",
  text: offerText({
    slotStart,
    appointmentStart: null,
    link: "https://example.test/nabidka/x",
  }),
});

/**
 * The clinic at `now`, the slot freed at 8:30 on Monday; `sent` names who got our offer of it and
 * when, tagged as offered.
 */
function clinic(
  now: string,
  sent: Record<string, string> = {},
  slot = SLOT,
): Snapshot {
  return snapshot({
    now: new Date(at(now)),
    cancelled: [cancelled(slot, { canceledAt: at("2026-12-14T08:30") })],
    openSlots: [openSlot(slot)],
    requests: PATIENTS.map(([name, appointment]) =>
      request(name, {
        appointments: [at(appointment)],
        tags: sent[name] ? [TAGS.offerSent] : [],
        messages: sent[name] ? [offerOf(slot, at(sent[name]))] : [],
      }),
    ),
  });
}

const SWEEP: Trigger = { kind: "sweep" };

const offeredTo = (
  state: Snapshot,
  trigger: Trigger = SWEEP,
  config: RunConfig = CONFIG,
) =>
  planRun(state, trigger, config).freedSlots.flatMap((freed) =>
    freed.wave.sending.map((candidate) => candidate.patientName),
  );

const FIRST_WAVE = {
  Petr: "2026-12-14T09:00",
  Jana: "2026-12-14T09:00",
  Martin: "2026-12-14T09:00",
};

describe("planRun: the next wave", () => {
  it("sends nothing new within the hour after the first wave", () => {
    expect(offeredTo(clinic("2026-12-14T09:59", FIRST_WAVE))).toEqual([]);
  });

  it("offers the next three an hour after the first wave", () => {
    expect(offeredTo(clinic("2026-12-14T10:00", FIRST_WAVE))).toEqual([
      "Alena",
      "Tomas",
      "Lucie",
    ]);
  });

  it("counts the hour from the last wave, not the first", () => {
    const twoWaves = {
      ...FIRST_WAVE,
      Alena: "2026-12-14T10:00",
      Tomas: "2026-12-14T10:00",
      Lucie: "2026-12-14T10:00",
    };
    expect(offeredTo(clinic("2026-12-14T10:30", twoWaves))).toEqual([]);
    expect(offeredTo(clinic("2026-12-14T11:00", twoWaves))).toEqual(["Karel"]);
  });

  it("goes sooner when half the time left to the slot is less than an hour", () => {
    // Binds only below an hour of lead time: half the time left must stay above it. The slot at
    // 10:30 is 90 minutes after the 9:00 wave of 5, so the next goes at 9:45.
    const close = { ...CONFIG, minLeadHours: 0.5 };
    const slot = at("2026-12-14T10:30");
    const urgentWave = {
      ...FIRST_WAVE,
      Alena: "2026-12-14T09:00",
      Tomas: "2026-12-14T09:00",
    };
    expect(
      offeredTo(clinic("2026-12-14T09:44", urgentWave, slot), SWEEP, close),
    ).toEqual([]);
    expect(
      offeredTo(clinic("2026-12-14T09:45", urgentWave, slot), SWEEP, close),
    ).toEqual(["Lucie", "Karel"]);
  });

  it("sends nothing when no candidate is left", () => {
    const everyone = Object.fromEntries(
      PATIENTS.map(([name]) => [name, "2026-12-14T09:00"]),
    );
    expect(offeredTo(clinic("2026-12-14T12:00", everyone))).toEqual([]);
  });

  it("sends nothing while the stop switch is on", () => {
    expect(
      offeredTo(clinic("2026-12-14T10:00", FIRST_WAVE), SWEEP, {
        ...CONFIG,
        stopped: true,
      }),
    ).toEqual([]);
  });

  it("sends the next wave at once when the demo asks for it", () => {
    expect(
      offeredTo(clinic("2026-12-14T09:01", FIRST_WAVE), {
        kind: "sweep",
        nextWaveNow: true,
      }),
    ).toEqual(["Alena", "Tomas", "Lucie"]);
  });
});
