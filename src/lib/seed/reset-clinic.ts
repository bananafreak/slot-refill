import { findExtensionTags, readClinicContext } from "../clinic-context.ts";
import { clearChoice } from "../eligible-choice.ts";
import type { MedevioClient, MedevioConfig } from "../medevio/client.ts";
import { assertTestApi, readSetup } from "./clinic.ts";
import { checkFlush, type FlushResult } from "./reset.ts";
import { runSeed } from "./seed.ts";

// The clean reset of the test clinic (ticket 02), for `pnpm seed:reset --go` and the live demo's
// Reset button (ticket 10): deletes every patient of the clinic with their requests and
// appointments (also patients added by hand in the app), checks the extension's tags survived,
// then seeds. It also deletes the clinic's saved choice of eligible types (ADR-008), first, so the
// seed's check reads ELIGIBLE_REQUEST_TYPE_IDS. Irreversible; runs only against the test API.

export async function resetTestClinic(
  medevio: MedevioClient,
  config: MedevioConfig,
  clearSavedChoice: (clinicSlug: string) => Promise<void> = clearChoice,
): Promise<FlushResult> {
  assertTestApi(config);
  await clearSavedChoice(config.clinicSlug);
  // The seed's setup must hold before anything goes: a reset never leaves the clinic empty.
  await readSetup(medevio);
  // The default soft flush skips records; only a hard flush empties the clinic.
  const deleted = await medevio.delete<FlushResult>(
    "/patientRecords?hardFlush=true",
  );
  checkFlush(deleted);
  // The delete counts deleted tags without naming them; the API cannot recreate ours.
  findExtensionTags((await readClinicContext(medevio)).tags);
  await runSeed(medevio, config, { write: true });
  return deleted;
}
