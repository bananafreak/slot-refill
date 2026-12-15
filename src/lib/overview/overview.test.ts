import { describe, expect, it } from "vitest";
import { at, request, TAGS } from "../planner/test-clinic.ts";
import { buildOverview } from "./overview.ts";
import {
  booked,
  canceller,
  declineAt,
  history,
  lateAt,
  mover,
  offerAt,
} from "./test-history.ts";

// The clinic overview (ticket 07): what it brought, and what happened to each freed slot.

const SLOT = at("2026-12-17T10:00");
const PETR_OLD = at("2027-01-25T10:00");

describe("a cancellation our move refilled", () => {
  it("is one row: who cancelled, how many were offered, who took it and how fast, its steps", () => {
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const petr = mover("Petr", {
      from: PETR_OLD,
      to: SLOT,
      movedAt: at("2026-12-14T08:45"),
      messages: [offerAt(SLOT, at("2026-12-14T08:30"))],
    });
    const jana = request("Jana", {
      appointments: [at("2027-01-18T10:00")],
      messages: [offerAt(SLOT, at("2026-12-14T08:30"))],
    });
    const overview = buildOverview(
      history({
        cancelled: [eva.cancelled],
        requests: [eva.request, petr.request, jana],
        bookings: [petr.booking],
      }),
    );
    const row = overview.slots.find((slot) => slot.start === SLOT);
    expect(row).toMatchObject({
      start: SLOT,
      freedBy: { kind: "cancel", patient: "Eva" },
      offered: 2,
      result: {
        kind: "moved",
        patient: "Petr",
        from: PETR_OLD,
        afterMinutes: 45,
      },
      late: 0,
    });
    expect(row?.steps).toEqual([
      { at: at("2026-12-14T08:00"), kind: "cancelled", patient: "Eva" },
      { at: at("2026-12-14T08:30"), kind: "offered", patient: "Petr" },
      { at: at("2026-12-14T08:30"), kind: "offered", patient: "Jana" },
      {
        at: at("2026-12-14T08:45"),
        kind: "moved",
        patient: "Petr",
        from: PETR_OLD,
      },
    ]);
    // The extension's last step: no run log, so the trace tells when it last acted.
    expect(overview.lastActionAt).toBe(at("2026-12-14T08:45"));
  });
});

const OTA_OLD = at("2027-03-01T10:00");

/** Eva cancelled; Petr moved into her slot, then Ota into Petr's old one. */
function chainOfTwo() {
  const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
  const petr = mover("Petr", {
    from: PETR_OLD,
    to: SLOT,
    movedAt: at("2026-12-14T08:45"),
    messages: [offerAt(SLOT, at("2026-12-14T08:30"))],
  });
  const ota = mover("Ota", {
    from: OTA_OLD,
    to: PETR_OLD,
    movedAt: at("2026-12-14T10:00"),
    messages: [offerAt(PETR_OLD, at("2026-12-14T09:00"))],
  });
  return {
    cancelled: [eva.cancelled, petr.cancelled, ota.cancelled],
    requests: [eva.request, petr.request, ota.request],
    bookings: [petr.booking, ota.booking],
  };
}

describe("free time pushed out", () => {
  it("measures how far a chain moved the free time: from the cancelled slot to the last it freed", () => {
    const chain = chainOfTwo();
    const { numbers, slots } = buildOverview(
      history({
        ...chain,
        bookings: [
          ...chain.bookings,
          booked(OTA_OLD, at("2026-12-14T11:00"), "Rita"),
        ],
      }),
    );
    expect(slots.map((s) => [s.freedBy, s.result.kind])).toEqual([
      [{ kind: "move", patient: "Ota" }, "refilled"],
      [{ kind: "move", patient: "Petr" }, "moved"],
      [{ kind: "cancel", patient: "Eva" }, "moved"],
    ]);
    // 17. 12. to 1. 3. is 74 days.
    expect(numbers).toMatchObject({
      pushedOutDays: 74,
      chainsAwaiting: 0,
      moved: 2,
      daysGained: 74,
    });
  });

  it("counts a chain whose last freed slot is free and ahead as awaiting", () => {
    const { numbers } = buildOverview(history(chainOfTwo()));
    expect(numbers).toMatchObject({ pushedOutDays: 74, chainsAwaiting: 1 });
  });

  it("still measures the push when the last freed slot passed empty, but nothing awaits", () => {
    const { numbers, slots } = buildOverview(
      history({ ...chainOfTwo(), now: new Date(at("2027-03-02T12:00")) }),
    );
    expect(slots[0]?.result).toEqual({ kind: "passed" });
    expect(numbers).toMatchObject({ pushedOutDays: 74, chainsAwaiting: 0 });
  });
});

describe("refilling", () => {
  it("counts the share refilled and the average time from freed to refilled", () => {
    const chain = chainOfTwo();
    const { numbers } = buildOverview(
      history({
        ...chain,
        bookings: [
          ...chain.bookings,
          booked(OTA_OLD, at("2026-12-14T11:00"), "Rita"),
        ],
      }),
    );
    // Eva's slot after 45 minutes, Petr's after 75, Ota's after 60.
    expect(numbers).toMatchObject({
      freed: 3,
      refilled: 3,
      averageRefillMinutes: 60,
    });
  });

  it("leaves out a cancellation the extension never took up, and one before the period", () => {
    const clinicCancel = canceller("Karel", SLOT, at("2026-12-14T08:00"));
    const early = canceller(
      "Lea",
      at("2026-12-20T10:00"),
      at("2026-11-30T10:00"),
    );
    const offeredEarly = request("Jana", {
      appointments: [at("2027-01-18T10:00")],
      messages: [offerAt(at("2026-12-20T10:00"), at("2026-11-30T11:00"))],
    });
    const { slots } = buildOverview(
      history({
        cancelled: [clinicCancel.cancelled, early.cancelled],
        requests: [clinicCancel.request, early.request, offeredEarly],
      }),
    );
    expect(slots).toEqual([]);
  });
});

describe("the burden on patients and their answers", () => {
  function answered() {
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const petr = mover("Petr", {
      from: PETR_OLD,
      to: SLOT,
      movedAt: at("2026-12-14T08:45"),
      messages: [offerAt(SLOT, at("2026-12-14T08:30"))],
    });
    const jana = request("Jana", {
      appointments: [at("2027-01-18T10:00")],
      messages: [
        offerAt(SLOT, at("2026-12-14T08:30")),
        declineAt(at("2026-12-14T08:40")),
      ],
    });
    const ivan = request("Ivan", {
      appointments: [at("2027-01-11T10:00")],
      tags: [TAGS.interest],
      messages: [
        offerAt(SLOT, at("2026-12-14T08:30")),
        lateAt(SLOT, at("2026-12-14T09:10")),
      ],
    });
    const olga = request("Olga", {
      appointments: [at("2027-01-04T10:00")],
      tags: [TAGS.optOut],
      messages: [offerAt(SLOT, at("2026-12-14T08:30"))],
    });
    return buildOverview(
      history({
        cancelled: [eva.cancelled],
        requests: [eva.request, petr.request, jana, ivan, olga],
        bookings: [petr.booking],
      }),
    );
  }

  it("counts messages per move, late accepts and opt-outs", () => {
    // Four offers, Jana's confirmation, Ivan's "jste v pořadí"; one move.
    expect(answered().numbers).toMatchObject({
      messages: 6,
      messagesPerMove: 6,
      late: 1,
      optOuts: 1,
    });
  });

  it("puts a decline, a late accept and an opt-out under the slot they answer", () => {
    const [row] = answered().slots;
    expect(row?.late).toBe(1);
    expect(row?.steps.map((s) => [s.kind, s.patient])).toEqual([
      ["cancelled", "Eva"],
      ["offered", "Petr"],
      ["offered", "Jana"],
      ["offered", "Ivan"],
      ["offered", "Olga"],
      ["opted-out", "Olga"],
      ["declined", "Jana"],
      ["moved", "Petr"],
      ["late", "Ivan"],
    ]);
  });
});

describe("a patient our moves took twice", () => {
  it("reads the move from the newest mark in the note", () => {
    const second = at("2026-12-16T10:00");
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const lea = canceller("Lea", second, at("2026-12-14T09:30"));
    // Petr went from 25. 1. to Eva's slot, then on to Lea's earlier one.
    const first = mover("Petr", {
      from: PETR_OLD,
      to: SLOT,
      movedAt: at("2026-12-14T08:45"),
      messages: [offerAt(SLOT, at("2026-12-14T08:30"))],
    });
    const again = mover("Petr", {
      from: SLOT,
      to: second,
      movedAt: at("2026-12-14T10:00"),
      messages: [offerAt(second, at("2026-12-14T09:40"))],
    });
    const atFirst = first.request.reservations.find((r) => !r.canceledAt);
    const note = `${atFirst?.note}\n${again.booking.note}`;
    const petr = {
      ...first.request,
      messages: [...first.request.messages, ...again.request.messages],
      reservations: [
        ...first.request.reservations.map((r) =>
          r.canceledAt ? r : { ...r, canceledAt: at("2026-12-14T10:00") },
        ),
        {
          ...(again.request
            .reservations[1] as (typeof again.request.reservations)[number]),
          requestId: first.request.id,
          note,
        },
      ],
    };
    const { slots, numbers } = buildOverview(
      history({
        cancelled: [
          eva.cancelled,
          lea.cancelled,
          first.cancelled,
          {
            ...again.cancelled,
            requestId: first.request.id,
            id: "petr-at-eva-slot",
          },
        ],
        requests: [eva.request, lea.request, petr],
        bookings: [
          first.booking,
          { ...again.booking, requestId: first.request.id, note },
        ],
      }),
    );
    const lea_ = slots.find((s) => s.start === second);
    expect(lea_?.result).toMatchObject({ kind: "moved", from: SLOT });
    // 25. 1. to 17. 12. is 39 days, 17. 12. to 16. 12. one more.
    expect(numbers.daysGained).toBe(40);
  });
});

describe("a slot the front desk refilled", () => {
  it("counts as refilled but pushes nothing out: no chain of ours filled it", () => {
    const eva = canceller("Eva", SLOT, at("2026-12-14T08:00"));
    const jana = request("Jana", {
      appointments: [at("2027-01-18T10:00")],
      messages: [offerAt(SLOT, at("2026-12-14T08:30"))],
    });
    const { numbers, slots } = buildOverview(
      history({
        cancelled: [eva.cancelled],
        requests: [eva.request, jana],
        bookings: [booked(SLOT, at("2026-12-14T09:00"), "Rita")],
      }),
    );
    expect(slots[0]?.result).toMatchObject({
      kind: "refilled",
      patient: "Rita",
      afterMinutes: 60,
    });
    expect(numbers).toMatchObject({ refilled: 1, pushedOutDays: null });
  });
});

describe("a time our moves freed twice", () => {
  /**
   * Eva cancelled A; Petr moved T → A, Karel K → T. Lea cancelled B; Karel moved on T → B. The
   * front desk booked Karel's old K and, later, T again.
   */
  function freedTwice() {
    const A = at("2026-12-16T10:00");
    const B = at("2026-12-18T10:00");
    const T = at("2027-01-10T10:00");
    const K = at("2027-02-10T10:00");
    const eva = canceller("Eva", A, at("2026-12-10T08:00"));
    const petr = mover("Petr", {
      from: T,
      to: A,
      movedAt: at("2026-12-10T09:00"),
      messages: [offerAt(A, at("2026-12-10T08:30"))],
    });
    const intoT = mover("Karel", {
      from: K,
      to: T,
      movedAt: at("2026-12-10T11:00"),
      messages: [offerAt(T, at("2026-12-10T10:00"))],
    });
    const lea = canceller("Lea", B, at("2026-12-12T08:00"));
    const onToB = mover("Karel", {
      from: T,
      to: B,
      movedAt: at("2026-12-12T09:00"),
      messages: [offerAt(B, at("2026-12-12T08:30"))],
    });
    const atT = intoT.request.reservations.find((r) => !r.canceledAt);
    const note = `${atT?.note}\n${onToB.booking.note}`;
    const karel = {
      ...intoT.request,
      messages: [...intoT.request.messages, ...onToB.request.messages],
      reservations: [
        ...intoT.request.reservations.map((r) =>
          r.canceledAt ? r : { ...r, canceledAt: at("2026-12-12T09:00") },
        ),
        {
          ...(onToB.request
            .reservations[1] as (typeof onToB.request.reservations)[number]),
          requestId: intoT.request.id,
          note,
        },
      ],
    };
    return history({
      cancelled: [
        eva.cancelled,
        petr.cancelled,
        intoT.cancelled,
        lea.cancelled,
        { ...onToB.cancelled, requestId: karel.id, id: "karel-at-T" },
      ],
      requests: [eva.request, petr.request, karel, lea.request],
      bookings: [
        petr.booking,
        intoT.booking,
        { ...onToB.booking, requestId: karel.id, note },
        booked(K, at("2026-12-11T09:00"), "Rita"),
        booked(T, at("2026-12-13T09:00"), "Ivo"),
      ],
    });
  }

  it("follows each freeing in its own chain and averages their push", () => {
    // Eva's A (16. 12.) ← Petr's T ← Karel's K (10. 2.): 56 days; Lea's B (18. 12.) ← Karel's T
    // (10. 1.): 23 days.
    expect(buildOverview(freedTwice()).numbers).toMatchObject({
      pushedOutDays: 39.5,
      chainsAwaiting: 0,
    });
  });

  it("counts patients moved earlier, not moves", () => {
    // Three moves: Petr once, Karel twice.
    expect(buildOverview(freedTwice()).numbers.moved).toBe(2);
  });
});

describe("a time refilled and freed again", () => {
  it("puts an answer under the freeing whose offer it answers", () => {
    const S = at("2026-12-17T10:00");
    const eva = canceller("Eva", S, at("2026-12-10T08:00"));
    const ivo = canceller("Ivo", S, at("2026-12-12T08:00"));
    const jana = request("Jana", {
      appointments: [at("2027-01-18T10:00")],
      messages: [
        offerAt(S, at("2026-12-10T08:30")),
        offerAt(S, at("2026-12-12T08:30")),
        declineAt(at("2026-12-12T08:40")),
      ],
    });
    const { slots } = buildOverview(
      history({
        cancelled: [eva.cancelled, ivo.cancelled],
        requests: [eva.request, ivo.request, jana],
        bookings: [booked(S, at("2026-12-11T09:00"), "Ivo")],
      }),
    );
    expect(
      slots.map((row) => row.steps.map((s) => [s.kind, s.patient])),
    ).toEqual([
      [
        ["cancelled", "Ivo"],
        ["offered", "Jana"],
        ["declined", "Jana"],
      ],
      [
        ["cancelled", "Eva"],
        ["offered", "Jana"],
        ["refilled", "Ivo"],
      ],
    ]);
  });
});
