import { describe, expect, it } from "vitest";
import { keepOpened } from "./opened-pages.ts";

// The patient pane keeps every page once opened (ticket 10). React may run the update twice
// (Strict Mode in development), and each page must stay there once: two frames with one key broke
// the pane.

describe("keepOpened", () => {
  it("adds a page opened for the first time", () => {
    expect(keepOpened(["/nabidka/a"], "/nabidka/b")).toEqual([
      "/nabidka/a",
      "/nabidka/b",
    ]);
  });

  it("keeps a page once when it is opened again, even by an update that runs twice", () => {
    const once = keepOpened([], "/nabidka/a");
    expect(keepOpened(once, "/nabidka/a")).toEqual(["/nabidka/a"]);
  });
});
