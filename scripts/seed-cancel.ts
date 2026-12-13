// Cancels the seeded appointment on the patient's behalf, the way the patient app does, so the
// test clinic gets a freed slot (ticket 02). Irreversible: CLAUDE.md rule 5 wants Pavel's go for
// every run. `pnpm seed:cancel` shows what it would cancel; `pnpm seed:cancel --go` cancels it.
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "../src/lib/medevio/client.ts";
import {
  assertTestApi,
  findSeededPatients,
  inPrague,
  minLeadHours,
  readRequests,
} from "../src/lib/seed/clinic.ts";
import { nextAppointment } from "../src/lib/seed/plan.ts";
import { SEED_TYPES } from "../src/lib/seed/roster.ts";

const REASON = "Nemohu přijít (testovací zrušení)";

type Canceled = {
  canceledAt: string | null;
  canceledReason: string | null;
  canceledReasonText: string | null;
};

try {
  const go = process.argv.includes("--go");
  const config = medevioConfigFromEnv();
  assertTestApi(config);
  const medevio = createMedevioClient(config);

  const patientId = (await findSeededPatients(medevio)).freed?.id;
  if (!patientId)
    throw new Error("No seeded patient to cancel for: run pnpm seed --write");
  // The same rule the seed uses to count the appointment to cancel as in place.
  const from = new Date(Date.now() + minLeadHours() * 60 * 60_000);
  const active = (await readRequests(medevio, patientId, [SEED_TYPES.eligible]))
    .flatMap((request) => request.reservations)
    .filter((reservation) => !reservation.canceledAt);
  const appointment = nextAppointment(active, from);
  if (!appointment)
    throw new Error(
      "The seeded patient has no appointment to cancel: run pnpm seed --write",
    );

  const when = inPrague(appointment.start);
  if (!go) {
    console.log(`Would cancel the appointment on ${when} (${appointment.id}).`);
    console.log("Irreversible. Cancel it with: pnpm seed:cancel --go");
  } else {
    const canceled = await medevio.post<Canceled>(
      `/calendar/reservations/${appointment.id}/cancel`,
      { patientId, canceledReasonText: REASON },
    );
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
