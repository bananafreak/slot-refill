import { describe, expect, it } from "vitest";
import { hubCards, typeCount } from "./hub-display";

// The hub's four cards as a visitor reads them: without the clinic cookie nothing about the clinic.

describe("hubCards", () => {
  it("opens only the product case and the simulation without the clinic cookie", () => {
    const cards = hubCards({ kind: "locked" });
    expect(cards.map((c) => [c.key, c.href])).toEqual([
      ["spec", "/spec"],
      ["demo", null],
      ["clinic", null],
      ["simulation", "/simulace"],
    ]);
    expect(cards[1].note).toBe("Otevřete odkazem pro kliniku.");
    expect(cards[2].note).toBe("Otevřete odkazem pro kliniku.");
    expect(cards.some((c) => c.status)).toBe(false);
  });

  it("opens all four and shows the clinic's state with the cookie", () => {
    const cards = hubCards({
      kind: "open",
      clinic: { stopped: false, eligibleTypes: 2 },
      demo: true,
    });
    expect(cards.map((c) => c.href)).toEqual([
      "/spec",
      "/demo",
      "/klinika",
      "/simulace",
    ]);
    expect(cards[2].status).toEqual({
      label: "Běží · 2 povolené typy",
      tone: "running",
    });
  });

  it("says the stop switch is on", () => {
    const [, , clinic] = hubCards({
      kind: "open",
      clinic: { stopped: true, eligibleTypes: 1 },
      demo: true,
    });
    expect(clinic.status).toEqual({
      label: "Zastaveno · 1 povolený typ",
      tone: "stopped",
    });
  });

  it("keeps the clinic open without a state when its settings do not load", () => {
    const [, , clinic] = hubCards({ kind: "open", clinic: null, demo: true });
    expect(clinic.href).toBe("/klinika");
    expect(clinic.status).toBeUndefined();
  });

  it("closes the demo outside the test clinic", () => {
    const [, demo] = hubCards({
      kind: "open",
      clinic: { stopped: false, eligibleTypes: 3 },
      demo: false,
    });
    expect(demo.href).toBeNull();
    expect(demo.note).toBe("Běží jen nad testovací klinikou.");
  });
});

describe("typeCount", () => {
  it("declines the Czech plural", () => {
    expect([0, 1, 2, 4, 5, 11].map(typeCount)).toEqual([
      "0 povolených typů",
      "1 povolený typ",
      "2 povolené typy",
      "4 povolené typy",
      "5 povolených typů",
      "11 povolených typů",
    ]);
  });
});
