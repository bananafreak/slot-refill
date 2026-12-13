// Clean reset of the test clinic (ticket 02): deletes every patient of the clinic with their
// requests and appointments (also patients added by hand in the app), checks the extension's
// tags survived, then seeds. Irreversible: CLAUDE.md rule 5 wants Pavel's go for every run.
// `pnpm seed:reset` shows what it would delete; `pnpm seed:reset --go` does it.
import {
  findExtensionTags,
  readClinicContext,
} from "../src/lib/clinic-context.ts";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import { assertTestApi } from "../src/lib/seed/clinic.ts";
import { checkFlush, type FlushResult } from "../src/lib/seed/reset.ts";
import { runSeed } from "../src/lib/seed/seed.ts";

const PAGE = 100;

try {
  const go = process.argv.includes("--go");
  const config = medevioConfigFromEnv();
  assertTestApi(config);
  const medevio = createMedevioClient(config);

  if (!go) {
    const patients = await medevio.post<unknown[]>("/patients/search", {
      filter: { inClinic: true },
      pagination: { limit: PAGE },
    });
    const count = patients.length < PAGE ? patients.length : `${PAGE}+`;
    console.log(
      `Would delete all ${count} patients of the test clinic with their requests and appointments, then seed.`,
    );
    console.log("Irreversible. Reset with: pnpm seed:reset --go");
  } else {
    // The default soft flush skips records; only a hard flush empties the clinic.
    const deleted = await medevio.delete<FlushResult>(
      "/patientRecords?hardFlush=true",
    );
    console.log("Deleted:");
    console.table(deleted);
    checkFlush(deleted);
    // The delete counts deleted tags without naming them; the API cannot recreate ours.
    findExtensionTags((await readClinicContext(medevio)).tags);
    console.log("The three extension tags are in place.\n");
    await runSeed(medevio, config, { write: true });
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
