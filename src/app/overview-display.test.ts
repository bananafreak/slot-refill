import { describe, expect, it } from "vitest";
import type { Overview } from "@/lib/overview/overview";
import { at } from "@/lib/planner/test-clinic";
import { displayOverview } from "./overview-display";

// The overview as the clinic reads it: Czech copy, Prague times, no ids for the browser.

const numbers: Overview["numbers"] = {
  pushedOutDays: 41.5,
  chainsAwaiting: 2,
  freed: 4,
  refilled: 3,
  averageRefillMinutes: 75,
  moved: 2,
  daysGained: 41.5,
  messages: 9,
  messagesPerMove: 4.5,
  late: 1,
  optOuts: 0,
};

const overview: Overview = {
  numbers,
  lastActionAt: null,
  slots: [
    {
      calendarId: "calendar-secret-id",
      start: at("2026-12-17T10:00"),
      end: at("2026-12-17T10:30"),
      freedAt: at("2026-12-14T08:00"),
      freedBy: { kind: "move", patient: "Petr" },
      offered: 0,
      result: { kind: "open" },
      late: 0,
      steps: [
        {
          at: at("2026-12-14T08:00"),
          kind: "freed-by-move",
          patient: "Petr",
        },
      ],
    },
  ],
};

describe("the overview's copy", () => {
  it("formats the numbers", () => {
    const display = displayOverview(overview, () => "Dr. Novák");
    expect(display.value.map((t) => [t.value, t.note])).toEqual([
      ["o 41,5 dní", "průměrně · 2 poslední termíny čekají na obsazení"],
      ["75 %", "3 z 4 uvolněných"],
      ["1 h 15 min", "průměrně"],
      ["2", "o 41,5 dní dřív celkem"],
    ]);
    expect(display.burden.map((t) => t.value)).toEqual(["4,5", "1", "0"]);
  });

  it("says plainly when no chain awaits and when there was no chain", () => {
    const one = displayOverview(
      {
        ...overview,
        numbers: { ...numbers, pushedOutDays: 1, chainsAwaiting: 1 },
      },
      () => "",
    ).value[0];
    expect([one?.label, one?.value, one?.note]).toEqual([
      "Volné místo posunuto",
      "o 1 den",
      "průměrně · 1 poslední termín čeká na obsazení",
    ]);
    const none = displayOverview(
      {
        ...overview,
        numbers: { ...numbers, pushedOutDays: null, chainsAwaiting: 0 },
      },
      () => "",
    ).value[0];
    expect([none?.value, none?.note]).toEqual([
      "–",
      "od zrušeného termínu k poslednímu uvolněnému",
    ]);
  });

  it("says a slot freed by a move and not offered yet waits, and sends no calendar id", () => {
    const [row] = displayOverview(overview, () => "Dr. Novák").rows;
    expect(row).toEqual({
      key: "slot-0",
      slot: "čt 17. 12. v 10:00",
      calendar: "Dr. Novák",
      freedBy: "přesun · Petr",
      offered: 0,
      result: "bez nabídky",
      open: true,
      late: 0,
      steps: [
        {
          time: "14. 12. 2026 8:00",
          patient: "Petr",
          what: "uvolněno přesunem na dřívější termín",
        },
      ],
    });
  });
});
