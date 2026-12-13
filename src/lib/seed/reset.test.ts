import { describe, expect, it } from "vitest";
import { checkFlush, type FlushResult } from "./reset.ts";

const flush = (overrides: Partial<FlushResult>): FlushResult => ({
  success: true,
  deletedPatientRecords: 7,
  skippedPatientRecords: 0,
  ...overrides,
});

describe("checkFlush", () => {
  it("passes a flush that deleted every record", () => {
    expect(() => checkFlush(flush({}))).not.toThrow();
  });

  it("stops the reset when the API skipped records, so the seed does not run on old data", () => {
    expect(() =>
      checkFlush(
        flush({
          deletedPatientRecords: 0,
          skippedPatientRecords: 7,
        }),
      ),
    ).toThrow(/skipped 7/);
  });

  it("stops the reset when the API reports no success", () => {
    expect(() => checkFlush(flush({ success: false }))).toThrow();
  });
});
