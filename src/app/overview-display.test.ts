import { describe, expect, it } from "vitest";
import type { Overview } from "@/lib/overview/overview";
import { at } from "@/lib/planner/test-clinic";
import { displayOverview } from "./overview-display";

// The overview as the clinic reads it: Czech copy, Prague times, no ids for the browser.

const numbers: Overview["numbers"] = {
  recoveredMinutes: 90,
  chainsInProgress: 2,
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
      ["1,5 h", "2 řetězy ještě běží"],
      ["75 %", "3 z 4 uvolněných"],
      ["1 h 15 min", "průměrně"],
      ["2", "o 41,5 dní dřív celkem"],
    ]);
    expect(display.burden.map((t) => t.value)).toEqual(["4,5", "1", "0"]);
  });

  it("says a slot freed by a move and not offered yet waits, and sends no calendar id", () => {
    const [row] = displayOverview(overview, () => "Dr. Novák").rows;
    expect(row).toEqual({
      key: "slot-0",
      slot: "čt 17. 12. v 10:00",
      calendar: "Dr. Novák",
      freedBy: "přesun: Petr",
      offered: 0,
      result: "čeká na nabídku",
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
