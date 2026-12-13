import { describe, expect, it } from "vitest";
import { type DemoCancel, refuseDemoCancel } from "./guard.ts";

const allowed: DemoCancel = {
  apiBaseUrl: "https://api.medevio.dev",
  clinicSlug: "connect-test",
  testClinicSlug: "connect-test",
  seededPatientIds: ["eva", "petr"],
  patientId: "eva",
};

describe("refuseDemoCancel", () => {
  it("allows a seeded patient of the configured test clinic on the test API", () => {
    expect(refuseDemoCancel(allowed)).toBeNull();
  });

  it("refuses a patient outside the seeded test set", () => {
    expect(refuseDemoCancel({ ...allowed, patientId: "real-patient" })).toBe(
      "not-seeded",
    );
  });

  it("refuses a clinic other than the configured test clinic", () => {
    expect(refuseDemoCancel({ ...allowed, clinicSlug: "real-clinic" })).toBe(
      "not-test-clinic",
    );
  });

  it("refuses when no test clinic is configured", () => {
    expect(refuseDemoCancel({ ...allowed, testClinicSlug: undefined })).toBe(
      "not-test-clinic",
    );
  });

  it("refuses the production API", () => {
    expect(
      refuseDemoCancel({ ...allowed, apiBaseUrl: "https://api.medevio.cz" }),
    ).toBe("not-test-api");
  });
});
