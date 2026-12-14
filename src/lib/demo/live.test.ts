import { describe, expect, it } from "vitest";
import type { Demo, LiveOffer, OfferState } from "./demo.ts";
import { demoVersion, nextRead, pagesToReload } from "./live.ts";

// How the live demo (ticket 10) re-reads the clinic: what a cancel waits for, and when to read.

const offer = (patient: string, sentAt: string): LiveOffer => ({
  patient,
  path: `/nabidka/${patient}`,
  sentAt,
  state: "waiting",
  typeId: "type-exam",
  appointment: null,
});
const demo = (offers: LiveOffer[]): Demo => ({
  calendar: [],
  rows: [],
  offers,
});

describe("demoVersion", () => {
  it("marks a new offer's arrival, not an old link expiring", () => {
    const before = demoVersion(
      demo([
        offer("Jana", "2026-12-14T08:30:00Z"),
        offer("Petr", "2026-12-13T09:00:00Z"),
      ]),
    );
    const expired = demoVersion(demo([offer("Jana", "2026-12-14T08:30:00Z")]));
    const arrived = demoVersion(
      demo([
        offer("Tomáš", "2026-12-14T09:00:00Z"),
        offer("Jana", "2026-12-14T08:30:00Z"),
      ]),
    );
    expect(expired.arrival).toBe(before.arrival);
    expect(arrived.arrival).not.toBe(before.arrival);
  });
});

describe("pagesToReload", () => {
  const page = (path: string, state: OfferState) => ({ path, state });

  it("reloads nothing while no patient answers", () => {
    const offers = [page("/a", "waiting"), page("/b", "waiting")];
    expect(pagesToReload(offers, offers)).toEqual([]);
  });

  it("reloads the patient who answered and the ones still to answer, whose time may be gone", () => {
    expect(
      pagesToReload(
        [page("/a", "waiting"), page("/b", "waiting"), page("/c", "declined")],
        [page("/a", "moved"), page("/b", "waiting"), page("/c", "declined")],
      ),
    ).toEqual(["/a", "/b"]);
  });

  it("reloads the pages still to answer when a new wave goes out: a new freed time may fit them", () => {
    // Pavel's run: Eva cancelled, five others got the offer, Jana's open page lacked the new time.
    expect(
      pagesToReload(
        [page("/jana", "waiting"), page("/petr", "moved")],
        [
          page("/new", "waiting"),
          page("/jana", "waiting"),
          page("/petr", "moved"),
        ],
      ),
    ).toEqual(["/jana"]);
  });
});

describe("nextRead", () => {
  const now = 1_000_000;

  it("reads every 2 s while a cancel's offers are awaited, and gives up after 30 s", () => {
    expect(
      nextRead({
        now,
        waitingSince: now - 5_000,
        lastActivity: now,
        failed: false,
      }),
    ).toEqual({ in: 2_000 });
    expect(
      nextRead({
        now,
        waitingSince: now - 31_000,
        lastActivity: now,
        failed: false,
      }),
    ).toEqual({ giveUp: true });
  });

  it("reads every 6 s while someone uses the page, and stops after 5 idle minutes", () => {
    expect(
      nextRead({
        now,
        waitingSince: null,
        lastActivity: now - 60_000,
        failed: false,
      }),
    ).toEqual({ in: 6_000 });
    expect(
      nextRead({
        now,
        waitingSince: null,
        lastActivity: now - 301_000,
        failed: false,
      }),
    ).toEqual({ idle: true });
  });

  it("backs off to 20 s after a failed read", () => {
    expect(
      nextRead({ now, waitingSince: null, lastActivity: now, failed: true }),
    ).toEqual({ in: 20_000 });
  });
});
