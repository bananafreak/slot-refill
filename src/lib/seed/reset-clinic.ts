import { findExtensionTags, readClinicContext } from "../clinic-context.ts";
import type { MedevioClient, MedevioConfig } from "../medevio/client.ts";
import { assertTestApi } from "./clinic.ts";
import { checkFlush, type FlushResult } from "./reset.ts";
import { assertSeedCanWrite, runSeed } from "./seed.ts";

// The clean reset of the test clinic (ticket 02), for `pnpm seed:reset --go` and the live demo's
// Reset button (ticket 10): deletes every patient of the clinic with their requests and
// appointments (also patients added by hand in the app), checks the extension's tags survived,
// then seeds. Irreversible; runs only against the test API, and checks the seed can run before it
// deletes anything, so a reset never leaves the clinic empty for a missing setting.

export async function resetTestClinic(
  medevio: MedevioClient,
  config: MedevioConfig,
): Promise<FlushResult> {
  assertTestApi(config);
  assertSeedCanWrite();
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
