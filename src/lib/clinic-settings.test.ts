import { describe, expect, it } from "vitest";
import type { Calendar, RequestType } from "./clinic-context.ts";
import { clinicSettings } from "./clinic-settings.ts";

const calendar = (id: string, name: string, deletedAt: string | null = null) =>
  ({ id, name, userId: null, deletedAt }) satisfies Calendar;

const type = (id: string, name: string, calendarIds: string[]) =>
  ({
    id,
    name,
    reservationLength: 20,
    requiresReservation: true,
    calendarIds,
  }) satisfies RequestType;

describe("clinicSettings", () => {
  const calendars = [
    calendar("c-nov", "MUDr. Novák"),
    calendar("c-akr", "Akutní"),
    calendar("c-old", "Starý kalendář", "2026-01-01T00:00:00Z"),
  ];

  it("lists every type, eligible ones first, each with its live calendars", () => {
    const settings = clinicSettings(
      [
        type("t-ock", "Očkování", ["c-nov"]),
        type("t-kon", "Kontrola", ["c-nov", "c-akr", "c-old"]),
        type("t-ekg", "EKG", []),
      ],
      calendars,
      ["t-kon"],
    );

    expect(settings.rows).toEqual([
      {
        id: "t-kon",
        name: "Kontrola",
        eligible: true,
        calendars: ["Akutní", "MUDr. Novák"],
      },
      { id: "t-ekg", name: "EKG", eligible: false, calendars: [] },
      {
        id: "t-ock",
        name: "Očkování",
        eligible: false,
        calendars: ["MUDr. Novák"],
      },
    ]);
    expect(settings.unknownEligibleIds).toEqual([]);
  });

  it("names an eligible id the clinic has no type for", () => {
    const settings = clinicSettings(
      [type("t-kon", "Kontrola", ["c-nov"])],
      calendars,
      ["t-kon", "t-gone"],
    );

    expect(settings.unknownEligibleIds).toEqual(["t-gone"]);
  });
});
