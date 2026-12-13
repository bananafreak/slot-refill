// Seeds the test clinic (ticket 02): adds roster patients who are missing and the next
// appointment to cancel, and never restores what a demo cycle used. `pnpm seed` prints the plan
// and the roster; `pnpm seed --write` creates it. Never cancels or deletes anything.
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import { assertTestApi } from "../src/lib/seed/clinic.ts";
import { runSeed } from "../src/lib/seed/seed.ts";

try {
  const config = medevioConfigFromEnv();
  assertTestApi(config);
  await runSeed(createMedevioClient(config), config, {
    write: process.argv.includes("--write"),
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
