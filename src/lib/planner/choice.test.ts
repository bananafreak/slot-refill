import { describe, expect, it } from "vitest";
import { planChoice } from "./choice.ts";
import {
  afterPetrMoved,
  clinic,
  DECLINE,
  JANA_APPOINTMENT,
  jana,
  linkOf,
  offerTo,
  PETR_APPOINTMENT,
  petr,
  reservationAt,
  SENT,
  SLOT,
} from "./offer-scenario.ts";
import type { PatientRequest } from "./snapshot.ts";
import {
  at,
  CALENDAR,
  CONFIG,
  cancelled,
  openSlot,
  plusMinutes,
  request,
  TAGS,
} from "./test-clinic.ts";

// A patient's choice on the offer page (ticket 06): what each click does in Medevio.

describe("Beru on a slot that is still free", () => {
  it("moves the appointment with the note, then removes the offer-sent tag", () => {
    const p = petr();
    const plan = planChoice(
      clinic([p]),
      linkOf(p),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    expect(plan.outcome).toBe("moved");
    expect(plan.steps).toEqual([
      {
        kind: "move",
        requestId: p.id,
        reservationId: reservationAt(p, PETR_APPOINTMENT)?.id,
        patientId: "patient-Petr",
        slot: {
          start: SLOT,
          end: plusMinutes(SLOT, 30),
          calendarId: CALENDAR,
          windowId: "window-1",
        },
        note: "přesunuto z termínu 25. 1. 2027 10:00; nabídnuto 1, pozdě 0",
      },
      { kind: "remove-tag", requestId: p.id, tagId: TAGS.offerSent },
    ]);
    expect(plan.freedReservationId).toBe(
      reservationAt(p, PETR_APPOINTMENT)?.id,
    );
  });
});

describe("Beru on a slot beyond the run's ten nearest", () => {
  it("still moves: the run's cap limits what it sends, not what a patient may take", () => {
    const p = petr();
    // Ten times nearer than Eva's, each freed by one of our moves and still free.
    const nearer = ["15", "16"].flatMap((day) =>
      ["10", "11", "12", "13", "14"].map((hour) => `2026-12-${day}T${hour}:00`),
    );
    const moved = nearer.map((local, index) =>
      request(`moved-${index}`, {
        appointments: [at("2026-12-14T12:00")],
        notes: [
          `přesunuto z termínu ${Number(local.slice(8, 10))}. 12. 2026 ${local.slice(11)}`,
        ],
      }),
    );
    const base = clinic([p, ...moved]);
    const state = {
      ...base,
      cancelled: [
        ...base.cancelled,
        ...nearer.map((local, index) =>
          cancelled(at(local), {
            requestId: moved[index]?.id,
            patientId: moved[index]?.patientId,
          }),
        ),
      ],
      openSlots: [...base.openSlots, ...nearer.map((l) => openSlot(at(l)))],
    };
    const plan = planChoice(
      state,
      linkOf(p),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    expect(plan.outcome).toBe("moved");
  });
});

describe("Beru on a slot someone else took", () => {
  it("keeps the appointment and puts the patient in the queue: tags, then the message", () => {
    const j = jana();
    const plan = planChoice(
      afterPetrMoved().state([j]),
      linkOf(j, JANA_APPOINTMENT),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    expect(plan.outcome).toBe("queued");
    expect(plan.steps).toEqual([
      { kind: "add-tag", requestId: j.id, tagId: TAGS.interest },
      { kind: "remove-tag", requestId: j.id, tagId: TAGS.offerSent },
      {
        kind: "send-message",
        requestId: j.id,
        clientMessageId: `late:${SLOT}`,
        text: "Termín čt 17. 12. v 10:00 už je obsazený. Jste v pořadí na další uvolněný termín.",
      },
    ]);
  });

  it("marks a request that was done done again after the message", () => {
    const j = jana({ done: true });
    const plan = planChoice(
      afterPetrMoved().state([j]),
      linkOf(j, JANA_APPOINTMENT),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    expect(plan.steps.map((s) => s.kind)).toEqual([
      "add-tag",
      "remove-tag",
      "send-message",
      "mark-done",
    ]);
  });

  it("sends nothing again when the patient is already queued for it", () => {
    const first = jana();
    const queuedState = afterPetrMoved().state([first]);
    const plan1 = planChoice(
      queuedState,
      linkOf(first, JANA_APPOINTMENT),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    const message = plan1.steps.find((s) => s.kind === "send-message");
    const queued = jana({
      id: first.id,
      tags: [TAGS.interest],
      messages: [
        offerTo(SLOT, JANA_APPOINTMENT),
        {
          createdAt: at("2026-12-14T09:05"),
          senderType: "STAFF",
          origin: "API",
          text: message?.kind === "send-message" ? message.text : "",
        },
      ],
    });
    const plan2 = planChoice(
      afterPetrMoved().state([queued]),
      linkOf(queued, JANA_APPOINTMENT),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    expect(plan2).toEqual({ outcome: "queued", steps: [] });
  });
});

describe("two accepts of one slot", () => {
  it("moves the first; the second, planned on the clinic after the move, is queued", () => {
    const p = petr();
    const j = jana();
    const both = clinic([p, j]);
    expect(
      planChoice(both, linkOf(p), { kind: "accept", slotStart: SLOT }, CONFIG)
        .outcome,
    ).toBe("moved");
    expect(
      planChoice(
        afterPetrMoved().state([j]),
        linkOf(j, JANA_APPOINTMENT),
        { kind: "accept", slotStart: SLOT },
        CONFIG,
      ).outcome,
    ).toBe("queued");
  });
});

describe("Beru after the link's appointment has moved", () => {
  it("moves nothing from a second tab: settled, nothing missing", () => {
    const { moved, state } = afterPetrMoved();
    const plan = planChoice(
      state([]),
      linkOf(moved),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    expect(plan).toEqual({
      outcome: "settled",
      steps: [],
      // The slot it freed: the chain's run may start again, harmlessly.
      freedReservationId: moved.reservations[0]?.id,
    });
  });

  it("completes only the tags a lost answer left behind", () => {
    const { moved, state } = afterPetrMoved();
    const untidy = { ...moved, tagIds: [TAGS.offerSent, TAGS.interest] };
    const plan = planChoice(
      { ...state([]), requests: [untidy] },
      linkOf(untidy),
      { kind: "accept", slotStart: SLOT },
      CONFIG,
    );
    expect(plan).toEqual({
      outcome: "settled",
      steps: [
        { kind: "remove-tag", requestId: untidy.id, tagId: TAGS.interest },
        { kind: "remove-tag", requestId: untidy.id, tagId: TAGS.offerSent },
      ],
      freedReservationId: moved.reservations[0]?.id,
    });
  });

  it("says the offer is gone when the appointment went another way (not our move)", () => {
    const p = petr();
    const gone: PatientRequest = {
      ...p,
      reservations: p.reservations.map((r) => ({
        ...r,
        canceledAt: at("2026-12-14T09:00"),
      })),
    };
    const plan = planChoice(
      clinic([gone]),
      linkOf(gone),
      { kind: "decline" },
      CONFIG,
    );
    expect(plan).toEqual({ outcome: "gone", steps: [] });
  });
});

describe("Nechci", () => {
  it("ends the open offer, then confirms; a done request is done again", () => {
    const p = petr({ done: true });
    const plan = planChoice(
      clinic([p]),
      linkOf(p),
      { kind: "decline" },
      CONFIG,
    );
    expect(plan).toEqual({
      outcome: "declined",
      steps: [
        { kind: "remove-tag", requestId: p.id, tagId: TAGS.offerSent },
        {
          kind: "send-message",
          requestId: p.id,
          clientMessageId: `decline:${SENT}`,
          text: DECLINE,
        },
        { kind: "mark-done", requestId: p.id },
      ],
    });
  });

  it("confirms once: a second click finds the confirmation after the offer", () => {
    const p = petr({
      tags: [],
      messages: [
        offerTo(SLOT, PETR_APPOINTMENT),
        {
          createdAt: at("2026-12-14T09:10"),
          senderType: "STAFF",
          origin: "API",
          text: DECLINE,
        },
      ],
    });
    expect(
      planChoice(clinic([p]), linkOf(p), { kind: "decline" }, CONFIG),
    ).toEqual({ outcome: "declined", steps: [] });
  });

  it("still works with the stop switch on", () => {
    const p = petr();
    expect(
      planChoice(
        clinic([p]),
        linkOf(p),
        { kind: "decline" },
        {
          ...CONFIG,
          stopped: true,
        },
      ).outcome,
    ).toBe("declined");
  });
});

describe("Neposílat", () => {
  it("adds the opt-out tag and removes the offer and interest tags", () => {
    const p = petr({ tags: [TAGS.offerSent, TAGS.interest] });
    expect(
      planChoice(clinic([p]), linkOf(p), { kind: "opt-out" }, CONFIG),
    ).toEqual({
      outcome: "opted-out",
      steps: [
        { kind: "add-tag", requestId: p.id, tagId: TAGS.optOut },
        { kind: "remove-tag", requestId: p.id, tagId: TAGS.interest },
        { kind: "remove-tag", requestId: p.id, tagId: TAGS.offerSent },
      ],
    });
  });
});

describe("Beru that changes nothing", () => {
  it("with the stop switch on: paused, the appointment stays", () => {
    const p = petr();
    expect(
      planChoice(
        clinic([p]),
        linkOf(p),
        { kind: "accept", slotStart: SLOT },
        {
          ...CONFIG,
          stopped: true,
        },
      ),
    ).toEqual({ outcome: "stopped", steps: [] });
  });

  it("from an expired link", () => {
    const p = petr();
    expect(
      planChoice(
        clinic([p]),
        { ...linkOf(p), expired: true },
        { kind: "accept", slotStart: SLOT },
        CONFIG,
      ),
    ).toEqual({ outcome: "expired", steps: [] });
  });

  it("on a slot later than the patient's appointment", () => {
    const p = petr({ appointments: [at("2026-12-16T10:00")] });
    expect(
      planChoice(
        clinic([p]),
        linkOf(p, at("2026-12-16T10:00")),
        { kind: "accept", slotStart: SLOT },
        CONFIG,
      ),
    ).toEqual({ outcome: "unavailable", steps: [] });
  });

  it("on a taken slot the patient was never offered (a forged click)", () => {
    const p = request("Ota", { appointments: [PETR_APPOINTMENT] });
    const { state } = afterPetrMoved();
    expect(
      planChoice(
        state([p]),
        linkOf(p),
        { kind: "accept", slotStart: SLOT },
        CONFIG,
      ),
    ).toEqual({ outcome: "unavailable", steps: [] });
  });

  it("for a patient who opted out on another request", () => {
    const p = petr();
    const other = request("Petr", { tags: [TAGS.optOut], typeId: "type-x" });
    expect(
      planChoice(
        clinic([p, other]),
        linkOf(p),
        { kind: "accept", slotStart: SLOT },
        CONFIG,
      ).outcome,
    ).toBe("unavailable");
  });

  it("from an offer sent to a request without an appointment (before such offers stopped)", () => {
    const hana = request("Hana", {
      tags: [TAGS.interest, TAGS.offerSent],
      messages: [offerTo(SLOT, null)],
    });
    expect(
      planChoice(
        clinic([hana]),
        linkOf(hana, null),
        { kind: "accept", slotStart: SLOT },
        CONFIG,
      ),
    ).toEqual({ outcome: "unavailable", steps: [] });
  });
});

describe("Chci být v pořadí, from an expired link", () => {
  const expired = (p: PatientRequest) => ({ ...linkOf(p), expired: true });

  it("tags the request, ends the open offer, then says the patient is in the queue", () => {
    const p = petr({ done: true });
    expect(
      planChoice(clinic([p]), expired(p), { kind: "join-queue" }, CONFIG),
    ).toEqual({
      outcome: "queued",
      steps: [
        { kind: "add-tag", requestId: p.id, tagId: TAGS.interest },
        { kind: "remove-tag", requestId: p.id, tagId: TAGS.offerSent },
        {
          kind: "send-message",
          requestId: p.id,
          clientMessageId: `queue:${SENT}`,
          text: "Jste v pořadí na další uvolněný termín. Váš současný termín zůstává.",
        },
        { kind: "mark-done", requestId: p.id },
      ],
    });
  });

  it("sends nothing again once the patient is in the queue", () => {
    const p = petr({
      tags: [TAGS.interest],
      messages: [
        offerTo(SLOT, PETR_APPOINTMENT),
        {
          createdAt: at("2026-12-15T10:00"),
          senderType: "STAFF",
          origin: "API",
          text: "Jste v pořadí na další uvolněný termín. Váš současný termín zůstává.",
        },
      ],
    });
    expect(
      planChoice(clinic([p]), expired(p), { kind: "join-queue" }, CONFIG),
    ).toEqual({ outcome: "queued", steps: [] });
  });

  it("works with the stop switch on: it is neither an offer nor a move", () => {
    const p = petr();
    expect(
      planChoice(
        clinic([p]),
        expired(p),
        { kind: "join-queue" },
        {
          ...CONFIG,
          stopped: true,
        },
      ).outcome,
    ).toBe("queued");
  });
});
