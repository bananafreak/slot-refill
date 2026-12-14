import "server-only";
import { readClinicContext } from "@/lib/clinic-context";
import { clinicSettings } from "@/lib/clinic-settings";
import { demoWrite, refuseDemoWrite } from "@/lib/demo/guard";
import { readChoice } from "@/lib/eligible-choice";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { runConfigFromEnv } from "@/lib/run-config";
import { DEMO_TYPE_IDS } from "@/lib/seed/roster";

// What the settings tab shows and saves against (ticket 13): the clinic's types, the eligible
// ones now, and when the clinic last changed them. The test clinic lists the demo's types only.

export async function loadSettings() {
  const medevioConfig = medevioConfigFromEnv();
  const saved = await readChoice(medevioConfig.clinicSlug);
  const { eligibleTypeIds } = runConfigFromEnv(
    process.env,
    saved?.typeIds ?? null,
  );
  const { requestTypes, calendars } = await readClinicContext(
    createMedevioClient(medevioConfig),
  );
  const testClinic = refuseDemoWrite(demoWrite(medevioConfig)) === null;
  return {
    clinicSlug: medevioConfig.clinicSlug,
    eligibleTypeIds,
    changedAt: saved?.changedAt ?? null,
    settings: clinicSettings(
      requestTypes,
      calendars,
      eligibleTypeIds,
      testClinic ? DEMO_TYPE_IDS : null,
    ),
  };
}
