import { describe, expect, it } from "vitest";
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
  SLOT,
} from "./offer-scenario.ts";
import { viewOffer } from "./offer-view.ts";
import {
  at,
  CONFIG,
  cancelled,
  openSlot,
  plusMinutes,
  request,
  snapshot,
  TAGS,
} from "./test-clinic.ts";

// The offer page (ticket 06): what the patient sees on each load.

describe("the offer page", () => {
  it("lists every free slot that fits, nearest first, next to the current appointment", () => {
    const earlier = at("2026-12-15T14:00");
    const tooLate = at("2027-02-01T10:00");
    const p = petr();
    const state = snapshot({
      cancelled: [
        cancelled(SLOT),
        cancelled(earlier, { patientId: "patient-ota" }),
        cancelled(tooLate, { patientId: "patient-ota" }),
      ],
      openSlots: [openSlot(SLOT), openSlot(earlier), openSlot(tooLate)],
      requests: [
        p,
        // Someone was offered the others, so the sweep keeps them (ADR-003).
        request("Ota", {
          appointments: [at("2027-03-01T10:00")],
          messages: [offerTo(earlier, null), offerTo(tooLate, null)],
        }),
      ],
    });
    expect(viewOffer(state, linkOf(p), CONFIG)).toEqual({
      kind: "open",
      appointmentStart: PETR_APPOINTMENT,
      queued: false,
      joinQueue: false,
      slots: [
        { start: earlier, end: plusMinutes(earlier, 30), taken: false },
        { start: SLOT, end: plusMinutes(SLOT, 30), taken: false },
      ],
    });
  });

  it("shows the offered slot as taken once someone else has it", () => {
    const j = jana();
    expect(
      viewOffer(
        afterPetrMoved().state([j]),
        linkOf(j, JANA_APPOINTMENT),
        CONFIG,
      ),
    ).toEqual({
      kind: "open",
      appointmentStart: JANA_APPOINTMENT,
      queued: false,
      joinQueue: true,
      slots: [{ start: SLOT, end: plusMinutes(SLOT, 30), taken: true }],
    });
  });

  it("offers the queue on a valid link once nothing free is left, not only after 24 hours", () => {
    const j = jana();
    const view = viewOffer(
      afterPetrMoved().state([j]),
      linkOf(j, JANA_APPOINTMENT),
      CONFIG,
    );
    expect(view.kind === "open" && view.joinQueue).toBe(true);
  });

  it("says the patient is in the queue after a late Beru", () => {
    const j = jana({
      tags: [TAGS.interest],
      messages: [
        offerTo(SLOT, JANA_APPOINTMENT),
        {
          createdAt: at("2026-12-14T09:05"),
          senderType: "STAFF",
          origin: "API",
          text: "Termín čt 17. 12. v 10:00 už je obsazený. Jste v pořadí na další uvolněný termín.",
        },
      ],
    });
    const view = viewOffer(
      afterPetrMoved().state([j]),
      linkOf(j, JANA_APPOINTMENT),
      CONFIG,
    );
    expect(view.kind === "open" && view.queued).toBe(true);
    // Already in the queue: nothing more to join.
    expect(view.kind === "open" && view.joinQueue).toBe(false);
  });

  it("shows only Hotovo once the link's appointment has moved", () => {
    const { moved, state } = afterPetrMoved();
    expect(viewOffer(state([]), linkOf(moved), CONFIG)).toEqual({
      kind: "settled",
    });
    expect(
      viewOffer(state([]), { ...linkOf(moved), expired: true }, CONFIG),
    ).toEqual({ kind: "settled" });
  });

  it("says the offer no longer holds when the appointment went another way", () => {
    const p = petr();
    const cancelledByClinic = {
      ...p,
      reservations: p.reservations.map((r) => ({
        ...r,
        canceledAt: at("2026-12-14T09:00"),
      })),
    };
    expect(
      viewOffer(clinic([cancelledByClinic]), linkOf(cancelledByClinic), CONFIG),
    ).toEqual({ kind: "gone" });
  });

  it("remembers a decline and an opt-out", () => {
    const declined = petr({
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
    expect(viewOffer(clinic([declined]), linkOf(declined), CONFIG)).toEqual({
      kind: "declined",
      appointmentStart: PETR_APPOINTMENT,
    });
    const optedOut = petr({ tags: [TAGS.optOut] });
    expect(viewOffer(clinic([optedOut]), linkOf(optedOut), CONFIG)).toEqual({
      kind: "opted-out",
      appointmentStart: PETR_APPOINTMENT,
    });
  });

  it("says an expired offer is over, the appointment stays, and offers the queue", () => {
    const p = petr();
    expect(
      viewOffer(clinic([p]), { ...linkOf(p), expired: true }, CONFIG),
    ).toEqual({
      kind: "expired",
      appointmentStart: PETR_APPOINTMENT,
      queued: false,
    });
  });

  it("says an expired link's patient is in the queue once they carry the interest tag", () => {
    const p = petr({ tags: [TAGS.interest] });
    expect(
      viewOffer(clinic([p]), { ...linkOf(p), expired: true }, CONFIG),
    ).toEqual({
      kind: "expired",
      appointmentStart: PETR_APPOINTMENT,
      queued: true,
    });
  });
});
