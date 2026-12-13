// The live demo (ticket 10) runs only on the test API, in the configured test clinic: the page
// opens patients' offer links, so a real clinic never gets it. Its writes of its own, booking the
// next appointment to cancel and cancelling it on the patient's behalf, check the same; a cancel only for a seeded invented patient (ticket 02). The API refuses a patient id
// that does not match the reservation, so the patient checked here is the one whose appointment goes.

export type DemoWrite = {
  apiBaseUrl: string;
  clinicSlug: string;
  /** DEMO_TEST_CLINIC_SLUG: unset turns the demo's buttons off. */
  testClinicSlug: string | undefined;
};

export type DemoCancel = DemoWrite & {
  /** The seeded patients found in the clinic by their external ids. */
  seededPatientIds: string[];
  patientId: string;
};

/** The deployment's side of the check: its Medevio API and clinic, and DEMO_TEST_CLINIC_SLUG. */
export function demoWriteFromEnv(
  medevio: { baseUrl: string; clinicSlug: string },
  env: Record<string, string | undefined> = process.env,
): DemoWrite {
  return {
    apiBaseUrl: medevio.baseUrl,
    clinicSlug: medevio.clinicSlug,
    testClinicSlug: env.DEMO_TEST_CLINIC_SLUG?.trim() || undefined,
  };
}

export type DemoRefusal = "not-test-api" | "not-test-clinic" | "not-seeded";

export function refuseDemoWrite(write: DemoWrite): DemoRefusal | null {
  if (new URL(write.apiBaseUrl).hostname !== "api.medevio.dev") {
    return "not-test-api";
  }
  if (!write.testClinicSlug || write.clinicSlug !== write.testClinicSlug) {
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
