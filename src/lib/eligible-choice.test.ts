import { describe, expect, it } from "vitest";
import {
  choiceStoreConfigured,
  parseChoice,
  serializeChoice,
} from "./eligible-choice.ts";

const NOW = new Date("2026-12-14T15:00:00Z");

describe("the saved choice of eligible request types", () => {
  it("reads back what it saved, ids trimmed and once each", () => {
    expect(parseChoice(serializeChoice([" a ", "b", "a"], NOW))).toEqual({
      typeIds: ["a", "b"],
      changedAt: NOW,
    });
  });

  it("refuses to save no type at all: that is the stop switch", () => {
    expect(() => serializeChoice([" ", ""], NOW)).toThrow(/At least one/);
  });

  it("refuses a file it cannot read rather than fall back to the variable", () => {
    for (const text of [
      "null",
      "[]",
      '{"typeIds":[],"changedAt":"2026-12-14T15:00:00Z"}',
      '{"typeIds":["a",3],"changedAt":"2026-12-14T15:00:00Z"}',
      '{"typeIds":["a"],"changedAt":"včera"}',
      '{"typeIds":["a"]}',
    ]) {
      expect(() => parseChoice(text)).toThrow(/unreadable/);
    }
    expect(() => parseChoice("not json")).toThrow();
  });

  it("uses a store only when the deployment has one", () => {
    expect(choiceStoreConfigured({})).toBe(false);
    expect(choiceStoreConfigured({ BLOB_READ_WRITE_TOKEN: " " })).toBe(false);
    expect(
      choiceStoreConfigured({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_x" }),
    ).toBe(true);
    expect(choiceStoreConfigured({ BLOB_STORE_ID: "store_x" })).toBe(true);
  });
});
