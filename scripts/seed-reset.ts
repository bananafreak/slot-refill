// Clean reset of the test clinic (ticket 02), see reset-clinic.ts. Irreversible: CLAUDE.md rule 5
// wants Pavel's go for every run from here.
// `pnpm seed:reset` shows what it would delete; `pnpm seed:reset --go` does it.
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import { assertTestApi } from "../src/lib/seed/clinic.ts";
import { resetTestClinic } from "../src/lib/seed/reset-clinic.ts";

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
    const deleted = await resetTestClinic(medevio, config);
    console.log("Deleted:");
    console.table(deleted);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
