// The clean reset's check (ticket 02): the seed may run only on a clinic the flush emptied.
// A soft flush (the API's default) skips records and reports success anyway.

export type FlushResult = {
  success: boolean;
  deletedPatientRecords: number;
  skippedPatientRecords: number;
};

export function checkFlush(result: FlushResult): void {
  if (!result.success) {
    throw new Error("The patient flush did not succeed; the seed did not run");
  }
  if (result.skippedPatientRecords > 0) {
    throw new Error(
      `The flush skipped ${result.skippedPatientRecords} patient records and deleted ${result.deletedPatientRecords}; the seed did not run`,
    );
  }
}
