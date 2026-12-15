import { describe, expect, it } from "vitest";
import type { Demo, LiveOffer, OfferState } from "./demo.ts";
import { demoVersion, framesToLoad, nextRead, pagesToReload } from "./live.ts";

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
  const all = new Set(["/a", "/b", "/c", "/jana", "/petr", "/new"]);

  it("reloads nothing while no patient answers", () => {
    const offers = [page("/a", "waiting"), page("/b", "waiting")];
    expect(pagesToReload(offers, offers, all)).toEqual([]);
  });

  it("reloads the patient who answered and the ones still to answer, whose time may be gone", () => {
    expect(
      pagesToReload(
        [page("/a", "waiting"), page("/b", "waiting"), page("/c", "declined")],
        [page("/a", "moved"), page("/b", "waiting"), page("/c", "declined")],
        all,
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
        all,
      ),
    ).toEqual(["/jana"]);
  });

  it("leaves a page that has not loaded yet: a reload would stop its load and leave the frame empty", () => {
    // Pavel's run, 2026-12-15: Petr answered while Martin's page was loading; the reload stopped
    // it, and the frame shrank to a blank strip until the demo was refreshed.
    expect(
      pagesToReload(
        [page("/petr", "waiting"), page("/martin", "waiting")],
        [page("/petr", "moved"), page("/martin", "waiting")],
        new Set(["/petr"]),
      ),
    ).toEqual(["/petr"]);
  });
});

describe("nextRead", () => {
  const now = 1_000_000;
  const read = (over: Partial<Parameters<typeof nextRead>[0]>) =>
    nextRead({
      now,
      waitingSince: null,
      followingSince: null,
      settlingSince: null,
      failed: false,
      ...over,
    });

  // The run sends a wave's offers one after another, half a second apart: a read between them saw
  // the first and the page stopped there, showing one offer of five (Pavel, 2026-12-14).
  it("reads on after a wave's first offer until no new one came for 4 s", () => {
    expect(read({ settlingSince: now - 2_500 })).toEqual({ in: 2_000 });
    expect(read({ settlingSince: now - 4_500 })).toEqual({ stop: true });
  });

  it("keeps a wave coming in read even after a patient's answer stopped being followed", () => {
    expect(
      read({ followingSince: now - 25_000, settlingSince: now - 1_000 }),
    ).toEqual({ in: 2_000 });
  });

  it("reads every 2 s while a cancel's offers are awaited, and gives up after 30 s", () => {
    expect(read({ waitingSince: now - 5_000 })).toEqual({ in: 2_000 });
    expect(read({ waitingSince: now - 31_000 })).toEqual({ giveUp: true });
  });

  it("reads nothing while nobody cancelled or answered: the page stays still", () => {
    expect(read({})).toEqual({ stop: true });
  });

  it("follows a patient's answer for 20 s, for the wave the move may send, then stops quietly", () => {
    expect(read({ followingSince: now - 5_000 })).toEqual({ in: 2_000 });
    expect(read({ followingSince: now - 21_000 })).toEqual({ stop: true });
  });

  it("backs off to 20 s after a failed read", () => {
    expect(read({ failed: true })).toEqual({ in: 20_000 });
  });
});

// The offered patients' pages load one at a time, the shown one first: six at once kept the server
// busy, so a move away from the demo waited for them.
describe("framesToLoad", () => {
  const order = ["/a", "/b", "/c"];
  const none = new Set<string>();

  it("starts with the shown page only", () => {
    expect([...framesToLoad(order, "/b", none, none)]).toEqual(["/b"]);
  });

  it("starts the next one only when every started page has loaded", () => {
    const started = new Set(["/b"]);
    expect([...framesToLoad(order, "/b", started, none)]).toEqual(["/b"]);
    expect([...framesToLoad(order, "/b", started, new Set(["/b"]))]).toEqual([
      "/b",
      "/a",
    ]);
  });

  it("starts a page the clinic opens at once, and never drops a started one", () => {
    const started = new Set(["/a", "/b"]);
    const loaded = new Set(["/a"]);
    expect([...framesToLoad(order, "/c", started, loaded)]).toEqual([
      "/a",
      "/b",
      "/c",
    ]);
  });

  it("stops when every page has loaded", () => {
    const all = new Set(order);
    expect(framesToLoad(order, "/a", all, all)).toEqual(all);
  });
});
