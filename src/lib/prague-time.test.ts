import { describe, expect, it } from "vitest";
import { formatPragueDate } from "./prague-time.ts";

describe("formatPragueDate", () => {
  it("gives the Prague day with the year and no time, even when UTC is still the day before", () => {
    expect(formatPragueDate("2026-12-12T23:30:00Z")).toBe("13. 12. 2026");
  });
});
