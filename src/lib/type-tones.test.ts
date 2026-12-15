import { describe, expect, it } from "vitest";
import { typeTones } from "./type-tones.ts";

// One colour per request type, the same on every page that shows it (demo calendar, clinic header).

describe("typeTones", () => {
  const clinicOrder = [
    "t-recept",
    "t-vys",
    "t-obt",
    "t-skola",
    "t-ridic",
    "t-prace",
    "t-odber",
  ];

  it("numbers the shown types in the clinic's order, whatever order they are given in", () => {
    const tones = typeTones(clinicOrder, ["t-prace", "t-vys", "t-ridic"]);
    expect([...tones]).toEqual([
      ["t-vys", 0],
      ["t-ridic", 1],
      ["t-prace", 2],
    ]);
  });

  it("gives a type the same tone on two pages that show the same set", () => {
    const set = ["t-vys", "t-obt", "t-skola", "t-ridic", "t-prace", "t-odber"];
    const demo = typeTones(clinicOrder, set);
    const clinic = typeTones(clinicOrder, [...set].reverse());
    expect(clinic.get("t-prace")).toBe(demo.get("t-prace"));
    expect(demo.get("t-recept")).toBeUndefined();
  });

  it("wraps past the palette", () => {
    const many = Array.from({ length: 8 }, (_, i) => `t-${i}`);
    expect(typeTones(many, many).get("t-7")).toBe(1);
  });
});
