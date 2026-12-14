import { describe, expect, it } from "vitest";
import { movedFromNote } from "./marks.ts";
import { offerText } from "./offer-message.ts";
import { planRun } from "./run.ts";
import type { PatientRequest, Snapshot, Step } from "./snapshot.ts";
import {
  announced,
  at,
  CONFIG,
  cancelled,
  openSlot,
  request,
  snapshot,
  TAGS,
} from "./test-clinic.ts";

// Offers in waves (ticket 05): who gets a message for which freed slot, and what goes with it.

/** A freed slot on Thursday, three days ahead: not urgent, a wave of 3. */
const SLOT = at("2026-12-17T10:00");

/** Candidates with later appointments; the latest ranks first. */
const PATIENTS = [
  ["Petr", "2027-01-25T10:00"],
  ["Jana", "2027-01-18T10:00"],
  ["Martin", "2027-01-11T10:00"],
  ["Alena", "2027-01-04T10:00"],
  ["Tomas", "2026-12-28T10:00"],
  ["Lucie", "2026-12-21T10:00"],
] as const;

function clinic(options: { slot?: string; requests?: PatientRequest[] } = {}): {
  state: Snapshot;
  trigger: ReturnType<typeof announced>;
} {
  const start = options.slot ?? SLOT;
  const cancellation = cancelled(start);
  return {
    state: snapshot({
      cancelled: [cancellation],
      openSlots: [openSlot(start)],
      requests:
        options.requests ??
        PATIENTS.map(([name, appointment]) =>
          request(name, { appointments: [at(appointment)] }),
        ),
    }),
    trigger: announced(cancellation),
  };
}

/** The steps in order, with requests named by their patient. */
function steps(state: Snapshot, plan: { steps: Step[] }) {
  const name = (requestId: string) =>
    state.requests.find((r) => r.id === requestId)?.patientName;
  return plan.steps.map((step) =>
    step.kind === "add-tag"
      ? `${step.kind} ${name(step.requestId)} ${step.tagId}`
      : `${step.kind} ${name(step.requestId)}`,
  );
}

/**
 * The clinic after Medevio carried out the steps at `when`: the offers in the threads, the tags on
 * the requests, a reopened request done again.
 */
function carriedOut(
  state: Snapshot,
  plan: { steps: Step[] },
  when = state.now,
) {
  const requests = state.requests.map((r) => ({
    ...r,
    tagIds: [...r.tagIds],
    messages: [...r.messages],
  }));
  for (const step of plan.steps) {
    const target = requests.find((r) => r.id === step.requestId);
    if (!target) throw new Error(`no request ${step.requestId}`);
    if (step.kind === "send-offer") {
      target.messages.push({
        createdAt: when.toISOString(),
        senderType: "STAFF",
        origin: "API",
        text: offerText({ ...step, link: "https://example.test/nabidka/x" }),
      });
      target.done = false;
    }
    if (step.kind === "add-tag") target.tagIds.push(step.tagId);
    if (step.kind === "mark-done") target.done = true;
  }
  return { ...state, requests };
}

describe("planRun: offers", () => {
  it("sends the first wave to the best three candidates, each tagged as offered", () => {
    const { state, trigger } = clinic();
    const plan = planRun(state, trigger, CONFIG);

    expect(steps(state, plan)).toEqual([
      "send-offer Petr",
      `add-tag Petr ${TAGS.offerSent}`,
      "send-offer Jana",
      `add-tag Jana ${TAGS.offerSent}`,
      "send-offer Martin",
      `add-tag Martin ${TAGS.offerSent}`,
    ]);
  });

  /** Patient names the run sends an offer to, in order. */
  const offeredTo = (state: Snapshot, plan: { steps: Step[] }) =>
    steps(state, plan)
      .filter((step) => step.startsWith("send-offer"))
      .map((step) => step.replace("send-offer ", ""));

  it("sends a wave of 5 when the slot starts within 48 hours, and 3 just after", () => {
    const urgent = clinic({ slot: at("2026-12-16T09:00") }); // exactly 48 h ahead
    expect(
      offeredTo(urgent.state, planRun(urgent.state, urgent.trigger, CONFIG)),
    ).toEqual(["Petr", "Jana", "Martin", "Alena", "Tomas"]);
    const later = clinic({ slot: at("2026-12-16T09:30") });
    expect(
      offeredTo(later.state, planRun(later.state, later.trigger, CONFIG)),
    ).toEqual(["Petr", "Jana", "Martin"]);
  });

  it("marks a request done again right after its offer when it was done before, and leaves an open one open", () => {
    const { state, trigger } = clinic({
      requests: [
        request("Petr", { appointments: [at("2027-01-25T10:00")], done: true }),
        request("Jana", { appointments: [at("2027-01-18T10:00")] }),
      ],
    });
    expect(steps(state, planRun(state, trigger, CONFIG))).toEqual([
      "send-offer Petr",
      `add-tag Petr ${TAGS.offerSent}`,
      "mark-done Petr",
      "send-offer Jana",
      `add-tag Jana ${TAGS.offerSent}`,
    ]);
  });

  it("sends nothing while the stop switch is on", () => {
    const { state, trigger } = clinic();
    const plan = planRun(state, trigger, { ...CONFIG, stopped: true });
    expect(plan.steps).toEqual([]);
    expect(plan.freedSlots[0]?.wave.sending).toEqual([]);
  });

  it("sends nothing new when the same trigger runs again", () => {
    const { state, trigger } = clinic();
    const after = carriedOut(state, planRun(state, trigger, CONFIG));
    expect(planRun(after, trigger, CONFIG).steps).toEqual([]);
  });

  it("keeps going with a slot already offered from the sweep, and sends nothing new", () => {
    const { state, trigger } = clinic();
    const after = carriedOut(state, planRun(state, trigger, CONFIG));
    const plan = planRun(after, { kind: "sweep" }, CONFIG);
    expect(plan.freedSlots.map((freed) => freed.slot.source)).toEqual([
      "offered",
    ]);
    expect(plan.steps).toEqual([]);
  });

  it("never restarts a time offered before it was booked and freed again: the clinic may have cancelled it", () => {
    const { state, trigger } = clinic();
    const offered = carriedOut(state, planRun(state, trigger, CONFIG));
    // Petr took the slot; later the clinic cancelled his appointment there.
    const again = cancelled(SLOT, {
      canceledAt: at("2026-12-14T10:00"),
      patientId: "patient-petr",
    });
    const later = {
      ...offered,
      now: new Date(at("2026-12-14T11:00")),
      cancelled: [...offered.cancelled, again],
    };
    const plan = planRun(later, { kind: "sweep" }, CONFIG);
    expect(plan.freedSlots).toEqual([]);
    expect(plan.notFreed.map((left) => left.reason)).toEqual(["not-announced"]);
  });

  it("lets a sweep that overlaps the webhook's run repeat only the webhook's own offers", () => {
    const { state, trigger } = clinic();
    const webhook = planRun(state, trigger, CONFIG);
    // The sweep reads the clinic after the webhook's run sent Petr's offer, before the rest.
    const midway = carriedOut(state, { steps: webhook.steps.slice(0, 2) });
    const sweep = planRun(midway, { kind: "sweep" }, CONFIG);

    const offers = (plan: { steps: Step[] }) =>
      plan.steps.filter((step) => step.kind === "send-offer");
    expect(offers(sweep)).toEqual(offers(webhook).slice(1));
  });

  /** Petr got our offer of another slot at `sentAt`, and his request still carries the tag. */
  function petrOffered(sentAt: string, tagged = true) {
    return clinic({
      requests: PATIENTS.map(([name, appointment]) =>
        request(name, {
          appointments: [at(appointment)],
          tags: name === "Petr" && tagged ? [TAGS.offerSent] : [],
          messages:
            name === "Petr"
              ? [
                  {
                    createdAt: sentAt,
                    senderType: "STAFF",
                    origin: "API",
                    text: offerText({
                      slotStart: at("2026-12-22T08:00"),
                      appointmentStart: at(appointment),
                      link: "https://example.test/nabidka/x",
                    }),
                  },
                ]
              : [],
        }),
      ),
    });
  }

  it("sends no second offer to a patient whose last offer is still open; the wave takes the next", () => {
    const { state, trigger } = petrOffered(at("2026-12-14T07:00"));
    expect(offeredTo(state, planRun(state, trigger, CONFIG))).toEqual([
      "Jana",
      "Martin",
      "Alena",
    ]);
  });

  it("pauses a patient who let the last offer expire for 7 more days, then offers again", () => {
    const paused = petrOffered(at("2026-12-06T09:01"));
    expect(
      offeredTo(paused.state, planRun(paused.state, paused.trigger, CONFIG)),
    ).not.toContain("Petr");
    const over = petrOffered(at("2026-12-06T09:00"));
    expect(
      offeredTo(over.state, planRun(over.state, over.trigger, CONFIG)),
    ).toContain("Petr");
  });

  /** Petr alone fits the slot. */
  const petrAlone = (state: Snapshot) => ({
    ...state,
    requests: state.requests.filter((r) => r.patientName === "Petr"),
  });

  it("offers a slot nobody else can take to a patient whose offer is still open: otherwise it is lost", () => {
    // No offer means no trace in Medevio: later runs and his page would never see the slot again.
    const { state, trigger } = petrOffered(at("2026-12-14T07:00"));
    const alone = petrAlone(state);
    expect(offeredTo(alone, planRun(alone, trigger, CONFIG))).toEqual(["Petr"]);
  });

  it("keeps the pause even for a slot nobody else can take", () => {
    const { state, trigger } = petrOffered(at("2026-12-06T09:01"));
    const alone = petrAlone(state);
    expect(offeredTo(alone, planRun(alone, trigger, CONFIG))).toEqual([]);
  });

  it("offers again right away once the patient reacted (the tag is gone)", () => {
    const { state, trigger } = petrOffered(at("2026-12-14T07:00"), false);
    expect(offeredTo(state, planRun(state, trigger, CONFIG))).toContain("Petr");
  });

  it("sends one offer per patient when several slots free up in one run, nearest slot first", () => {
    // Karel took an earlier time through our move, which freed his Friday slot.
    const karel = request("Karel", {
      appointments: [at("2026-12-15T10:00")],
      notes: [movedFromNote(at("2026-12-18T10:00"))],
    });
    const friday = cancelled(at("2026-12-18T10:00"), {
      requestId: karel.id,
      patientId: karel.patientId,
    });
    const thursday = cancelled(at("2026-12-17T10:00"));
    const state = snapshot({
      cancelled: [friday, thursday],
      openSlots: [openSlot(friday.start), openSlot(thursday.start)],
      requests: [
        karel,
        ...PATIENTS.map(([name, appointment]) =>
          request(name, { appointments: [at(appointment)] }),
        ),
      ],
    });
    const plan = planRun(state, announced(thursday), CONFIG);

    expect(
      plan.freedSlots.map((freed) =>
        freed.wave.sending.map((candidate) => candidate.patientName),
      ),
    ).toEqual([
      ["Petr", "Jana", "Martin"],
      ["Alena", "Tomas", "Lucie"],
    ]);
  });
});
