import { describe, expect, it } from "vitest";
import { booked, canceller, history, mover } from "../overview/test-history.ts";
import { offerText } from "../planner/offer-message.ts";
import type { Message } from "../planner/snapshot.ts";
import { at, request } from "../planner/test-clinic.ts";
import { buildDemo } from "./demo.ts";

// The live demo (ticket 10): the clinic calendar, the run's steps and the offered patients' pages,
// all from what the overview reads. Now is Mon 14 Dec 12:00 Prague.

const SLOT = at("2026-12-17T10:00");
const PETR_OLD = at("2027-01-25T10:00");
const JANA_AT = at("2027-01-18T10:00");

const offer = (sentAt: string, token: string): Message => ({
  createdAt: sentAt,
  senderType: "STAFF",
  origin: "API",
  text: offerText({
    slotStart: SLOT,
    appointmentStart: JANA_AT,
    link: `https://slot-refill.vercel.app/nabidka/${token}`,
  }),
});

describe("the calendar pane", () => {
  it("shows a freed slot on offer among the appointments ahead", () => {
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const jana = request("Jana", {
      appointments: [JANA_AT],
      messages: [offer(at("2026-12-14T08:30"), "jana-token")],
    });
    const demo = buildDemo(
      history({ cancelled: [eva.cancelled], requests: [eva.request, jana] }),
      [booked(JANA_AT, at("2026-12-01T09:00"), "Jana")],
    );
    expect(demo.calendar).toEqual([
      { start: SLOT, kind: "freed", patient: null, offered: 1 },
      { start: JANA_AT, kind: "booked", patient: "Jana", offered: 0 },
    ]);
  });

  it("shows the patient our move brought to the slot, and the later time the move freed", () => {
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const petr = mover("Petr", {
      from: PETR_OLD,
      to: SLOT,
      movedAt: at("2026-12-14T08:45"),
      messages: [offer(at("2026-12-14T08:30"), "petr-token")],
    });
    const demo = buildDemo(
      history({
        cancelled: [eva.cancelled, petr.cancelled],
        requests: [eva.request, petr.request],
        bookings: [petr.booking],
      }),
      [petr.booking],
    );
    expect(demo.calendar).toEqual([
      { start: SLOT, kind: "moved-here", patient: "Petr", offered: 0 },
      { start: PETR_OLD, kind: "freed", patient: null, offered: 0 },
    ]);
  });
});

describe("the offered patients pane", () => {
  it("opens the page behind each offer link still valid, newest first", () => {
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const jana = request("Jana", {
      appointments: [JANA_AT],
      messages: [offer(at("2026-12-14T08:30"), "jana-token")],
    });
    const tomas = request("Tomáš", {
      appointments: [at("2027-01-11T10:00")],
      messages: [offer(at("2026-12-14T09:00"), "tomas-token")],
    });
    // Sent the day before, more than 24 hours ago: the link has expired.
    const lucie = request("Lucie", {
      appointments: [at("2026-12-21T10:00")],
      messages: [offer(at("2026-12-13T11:00"), "lucie-token")],
    });
    const demo = buildDemo(
      history({
        cancelled: [eva.cancelled],
        requests: [eva.request, jana, tomas, lucie],
      }),
      [],
    );
    expect(demo.offers).toEqual([
      {
        patient: "Tomáš",
        path: "/nabidka/tomas-token",
        sentAt: at("2026-12-14T09:00"),
      },
      {
        patient: "Jana",
        path: "/nabidka/jana-token",
        sentAt: at("2026-12-14T08:30"),
      },
    ]);
  });
});
