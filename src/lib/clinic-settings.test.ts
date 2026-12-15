import { describe, expect, it } from "vitest";
import type { Calendar, RequestType } from "./clinic-context.ts";
import { chosenTypes, clinicSettings } from "./clinic-settings.ts";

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

  it("lists the types with a live calendar by name, each with its live calendars", () => {
    const settings = clinicSettings(
      [
        type("t-ock", "Očkování", ["c-nov"]),
        type("t-kon", "Kontrola", ["c-nov", "c-akr", "c-old"]),
        type("t-ekg", "EKG", []),
        type("t-rtg", "RTG", ["c-old"]),
      ],
      calendars,
      ["t-ock"],
    );

    expect(settings.rows).toEqual([
      {
        id: "t-kon",
        name: "Kontrola",
        eligible: false,
        calendars: ["Akutní", "MUDr. Novák"],
      },
      {
        id: "t-ock",
        name: "Očkování",
        eligible: true,
        calendars: ["MUDr. Novák"],
      },
    ]);
    expect(settings.unknownEligibleIds).toEqual([]);
  });

  it("lists only the given types when there is a list (the test clinic's demo types)", () => {
    const settings = clinicSettings(
      [
        type("t-ock", "Očkování", ["c-nov"]),
        type("t-kon", "Kontrola", ["c-nov"]),
      ],
      calendars,
      ["t-kon"],
      ["t-kon"],
    );

    expect(settings.rows.map((row) => row.id)).toEqual(["t-kon"]);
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

describe("clinicSettings with one calendar", () => {
  it("hides the calendars column: one live calendar tells nothing", () => {
    const one = [
      calendar("c-one", "Connect test"),
      calendar("c-old", "Starý kalendář", "2026-01-01T00:00:00Z"),
    ];
    const settings = clinicSettings(
      [type("t-ock", "Očkování", ["c-one"])],
      one,
      [],
    );
    expect(settings.showCalendars).toBe(false);
    expect(settings.rows.map((r) => r.id)).toEqual(["t-ock"]);
  });

  it("shows it when there are several", () => {
    const two = [calendar("c-nov", "MUDr. Novák"), calendar("c-akr", "Akutní")];
    expect(clinicSettings([], two, []).showCalendars).toBe(true);
  });
});

describe("chosenTypes", () => {
  const row = (id: string) => ({
    id,
    name: id,
    eligible: false,
    calendars: ["A"],
  });
  const rows = [row("t-kon"), row("t-ock")];

  it("takes the listed types switched on and keeps an eligible type the tab does not list", () => {
    expect(chosenTypes(["t-kon", "t-hidden"], rows, ["t-ock"])).toEqual([
      "t-hidden",
      "t-ock",
    ]);
  });

  it("ignores an id the form sends for a type the tab does not list", () => {
    expect(chosenTypes(["t-kon"], rows, ["t-kon", "t-followup"])).toEqual([
      "t-kon",
    ]);
  });
});
