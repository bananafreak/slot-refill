import { describe, expect, it } from "vitest";
import { booked, canceller, history, mover } from "../overview/test-history.ts";
import { DECLINE_TEXT, queueText } from "../planner/marks.ts";
import { offerText } from "../planner/offer-message.ts";
import type { Message } from "../planner/snapshot.ts";
import { at, EXAM, request, TAGS } from "../planner/test-clinic.ts";
import { buildDemo } from "./demo.ts";

// The live demo (ticket 10): the clinic calendar, the run's steps and the offered patients' pages,
// all from what the overview reads. Now is Mon 14 Dec 12:00 Prague.

const SLOT = at("2026-12-17T10:00");
const PETR_OLD = at("2027-01-25T10:00");
const JANA_AT = at("2027-01-18T10:00");
const TOMAS_AT = at("2027-01-11T10:00");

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
      [{ ...booked(JANA_AT, at("2026-12-01T09:00"), "Jana"), typeId: EXAM }],
      [],
      [EXAM],
    );
    expect(demo.calendar).toEqual([
      {
        start: SLOT,
        kind: "freed",
        patient: null,
        offered: 1,
        cancellable: false,
        typeId: EXAM,
        offerable: true,
      },
      {
        start: JANA_AT,
        kind: "booked",
        patient: "Jana",
        offered: 0,
        cancellable: false,
        typeId: EXAM,
        offerable: true,
      },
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
      [{ ...petr.booking, typeId: EXAM }],
      [],
      [EXAM],
    );
    expect(demo.calendar).toEqual([
      {
        start: SLOT,
        kind: "moved-here",
        patient: "Petr",
        offered: 0,
        cancellable: false,
        typeId: EXAM,
        offerable: true,
      },
      {
        start: PETR_OLD,
        kind: "freed",
        patient: null,
        offered: 0,
        cancellable: false,
        typeId: EXAM,
        offerable: true,
      },
    ]);
  });

  it("lets the demo cancel only a seeded test patient's appointment", () => {
    const demo = buildDemo(
      history(),
      [
        {
          ...booked(JANA_AT, at("2026-12-01T09:00"), "Jana"),
          patientId: "seeded-jana",
        },
        {
          ...booked(PETR_OLD, at("2026-12-01T09:00"), "Real"),
          patientId: "real-patient",
        },
      ],
      ["seeded-jana"],
    );
    expect(demo.calendar.map((e) => [e.patient, e.cancellable])).toEqual([
      ["Jana", true],
      ["Real", false],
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
      appointments: [TOMAS_AT],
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
        state: "waiting",
        typeId: EXAM,
        appointment: TOMAS_AT,
      },
      {
        patient: "Jana",
        path: "/nabidka/jana-token",
        sentAt: at("2026-12-14T08:30"),
        state: "waiting",
        typeId: EXAM,
        appointment: JANA_AT,
      },
    ]);
  });
});

describe("types that are never offered", () => {
  it("shows an appointment of a type outside the eligible ones as one the extension never offers", () => {
    const demo = buildDemo(
      history(),
      [
        {
          ...booked(JANA_AT, at("2026-12-01T09:00"), "Karel"),
          typeId: "type-blood",
        },
      ],
      [],
      [EXAM],
    );
    expect(demo.calendar.map((e) => [e.patient, e.offerable])).toEqual([
      ["Karel", false],
    ]);
  });

  it("shows such an appointment, once cancelled, as a free time nobody is offered", () => {
    const demo = buildDemo(
      history(),
      [],
      [],
      [EXAM],
      [{ start: JANA_AT, calendarId: "calendar-1", typeId: "type-blood" }],
    );
    expect(demo.calendar).toEqual([
      {
        start: JANA_AT,
        kind: "freed",
        patient: null,
        offered: 0,
        cancellable: false,
        typeId: "type-blood",
        offerable: false,
      },
    ]);
  });
});

describe("why a patient got the offer", () => {
  it("shows the request type and the patient's appointment now, the new one after a move", () => {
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
      [],
    );
    expect(
      demo.offers.map((o) => [o.patient, o.typeId, o.appointment]),
    ).toEqual([["Petr", EXAM, SLOT]]);
  });
});

describe("where each offer stands", () => {
  const ours = (createdAt: string, text: string): Message => ({
    createdAt,
    senderType: "STAFF",
    origin: "API",
    text,
  });

  it("puts the patients still to answer first, then the ones who decided, by what they did", () => {
    const sent = at("2026-12-14T08:30");
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const petr = mover("Petr", {
      from: PETR_OLD,
      to: SLOT,
      movedAt: at("2026-12-14T08:45"),
      messages: [offer(sent, "petr")],
    });
    const jana = request("Jana", {
      appointments: [JANA_AT],
      messages: [
        offer(sent, "jana"),
        ours(at("2026-12-14T08:50"), queueText(SLOT)),
      ],
    });
    const tomas = request("Tomáš", {
      appointments: [at("2027-01-11T10:00")],
      messages: [
        offer(sent, "tomas"),
        ours(at("2026-12-14T08:40"), DECLINE_TEXT),
      ],
    });
    const alena = request("Alena", {
      appointments: [at("2027-01-04T10:00")],
      messages: [offer(sent, "alena")],
      tags: [TAGS.optOut],
    });
    const martin = request("Martin", {
      appointments: [at("2027-01-12T10:00")],
      messages: [offer(at("2026-12-14T09:00"), "martin")],
    });
    const demo = buildDemo(
      history({
        cancelled: [eva.cancelled, petr.cancelled],
        requests: [eva.request, petr.request, jana, tomas, alena, martin],
        bookings: [petr.booking],
      }),
      [],
    );
    expect(demo.offers.map((o) => [o.patient, o.state])).toEqual([
      ["Martin", "waiting"],
      ["Petr", "moved"],
      ["Jana", "queued"],
      ["Tomáš", "declined"],
      ["Alena", "opted-out"],
    ]);
  });
});
