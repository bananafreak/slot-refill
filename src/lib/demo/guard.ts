import { TEST_CLINIC_SLUG } from "../seed/roster.ts";

// The live demo (ticket 10) runs only on the test API, in the configured test clinic: the page
// opens patients' offer links, so a real clinic never gets it. Its writes of its own, booking the
// next appointment to cancel and cancelling it on the patient's behalf, check the same; a cancel only for a seeded invented patient (ticket 02). The API refuses a patient id
// that does not match the reservation, so the patient checked here is the one whose appointment goes.

export type DemoWrite = {
  apiBaseUrl: string;
  clinicSlug: string;
  /** The seeded test clinic (ticket 02). */
  testClinicSlug: string;
};

export type DemoCancel = DemoWrite & {
  /** The seeded patients found in the clinic by their external ids. */
  seededPatientIds: string[];
  patientId: string;
};

/** The deployment's side of the check: its Medevio API and clinic, against the test clinic. */
export function demoWrite(medevio: {
  baseUrl: string;
  clinicSlug: string;
}): DemoWrite {
  return {
    apiBaseUrl: medevio.baseUrl,
    clinicSlug: medevio.clinicSlug,
    testClinicSlug: TEST_CLINIC_SLUG,
  };
}

export type DemoRefusal = "not-test-api" | "not-test-clinic" | "not-seeded";

export function refuseDemoWrite(write: DemoWrite): DemoRefusal | null {
  if (new URL(write.apiBaseUrl).hostname !== "api.medevio.dev") {
    return "not-test-api";
  }
  if (write.clinicSlug !== write.testClinicSlug) {
    return "not-test-clinic";
  }
  return null;
}

export function refuseDemoCancel(cancel: DemoCancel): DemoRefusal | null {
  const refusal = refuseDemoWrite(cancel);
  if (refusal) return refusal;
  if (!cancel.seededPatientIds.includes(cancel.patientId)) return "not-seeded";
  return null;
}
