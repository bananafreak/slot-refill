// Cancels the seeded appointment on the patient's behalf, the way the patient app does, so the
// test clinic gets a freed slot (ticket 02). Irreversible: CLAUDE.md rule 5 wants Pavel's go for
// every run. `pnpm seed:cancel` shows what it would cancel; `pnpm seed:cancel --go` cancels it.
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import {
  cancelOnPatientsBehalf,
  findAppointmentToCancel,
} from "../src/lib/seed/cancel.ts";
import { assertTestApi, inPrague } from "../src/lib/seed/clinic.ts";

try {
  const go = process.argv.includes("--go");
  const config = medevioConfigFromEnv();
  assertTestApi(config);
  const medevio = createMedevioClient(config);

  const appointment = await findAppointmentToCancel(medevio);
  if (!appointment)
    throw new Error(
      "The seeded patient has no appointment to cancel: run pnpm seed --write",
    );

  const when = inPrague(appointment.start);
  if (!go) {
    console.log(`Would cancel the appointment on ${when} (${appointment.id}).`);
    console.log("Irreversible. Cancel it with: pnpm seed:cancel --go");
  } else {
    const canceled = await cancelOnPatientsBehalf(medevio, appointment);
    console.log(`Cancelled the appointment on ${when}.`);
    console.table({
      canceledAt: canceled.canceledAt,
      canceledReason: canceled.canceledReason,
      canceledReasonText: canceled.canceledReasonText,
    });
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
