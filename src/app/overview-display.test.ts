import { describe, expect, it } from "vitest";
import type { Overview } from "@/lib/overview/overview";
import { at } from "@/lib/planner/test-clinic";
import { displayOverview } from "./overview-display";

// The overview as the clinic reads it: Czech copy, Prague times, no ids for the browser.

const numbers: Overview["numbers"] = {
  pushedOutDays: 41.5,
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
      ["o 41,5 dní", "průměr na jedno zrušení"],
      ["75 %", "3 z 4 uvolněných"],
      ["1 h 15 min", "průměrně"],
      ["2", "o 41,5 dní dřív celkem"],
    ]);
    expect(display.burden.map((t) => t.value)).toEqual(["4,5", "1", "0"]);
  });

  it("never says 0 min: a refill within the minute reads 1 min", () => {
    const row = overview.slots[0] as Overview["slots"][number];
    const display = displayOverview(
      {
        numbers: { ...numbers, averageRefillMinutes: 0 },
        lastActionAt: null,
        slots: [
          {
            ...row,
            offered: 5,
            result: {
              kind: "moved",
              patient: "Tomáš",
              from: row.start,
              at: row.freedAt,
              afterMinutes: 0,
              patientId: "p",
            },
          },
        ],
      },
      () => "",
    );
    expect(display.value[2]?.value).toBe("1 min");
    expect(display.rows[0]?.result).toBe("Tomáš za 1 min");
  });

  it("names the tile plainly and says what the number averages", () => {
    const one = displayOverview(
      { ...overview, numbers: { ...numbers, pushedOutDays: 1 } },
      () => "",
    ).value[0];
    expect([one?.label, one?.value, one?.note]).toEqual([
      "Volno odsunuto",
      "o 1 den",
      "průměr na jedno zrušení",
    ]);
    const none = displayOverview(
      { ...overview, numbers: { ...numbers, pushedOutDays: null } },
      () => "",
    ).value[0];
    expect(none?.value).toBe("–");
  });

  it("gives each row its state for its colour: filled, offering, no offer, passed", () => {
    const row = overview.slots[0] as Overview["slots"][number];
    const states = (
      [
        [
          {
            kind: "moved",
            patient: "Petr",
            from: row.start,
            afterMinutes: 5,
            patientId: "p",
          },
          3,
        ],
        [{ kind: "refilled", patient: null, afterMinutes: 5 }, 0],
        [{ kind: "open" }, 2],
        [{ kind: "open" }, 0],
        [{ kind: "passed" }, 1],
      ] as const
    ).map(
      ([result, offered]) =>
        displayOverview(
          { ...overview, slots: [{ ...row, result, offered } as typeof row] },
          () => "",
        ).rows[0]?.state,
    );
    expect(states).toEqual(["filled", "filled", "offering", "none", "passed"]);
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
      state: "none",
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
