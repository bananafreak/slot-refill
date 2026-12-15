"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import {
  type DemoRefusal,
  demoWrite,
  refuseDemoCancel,
  refuseDemoWrite,
} from "@/lib/demo/guard";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { runFromEnv } from "@/lib/run/offer-run";
import { runConfig } from "@/lib/run-config";
import {
  cancelOnPatientsBehalf,
  findSeededAppointmentAt,
} from "@/lib/seed/cancel";
import { resetTestClinic } from "@/lib/seed/reset-clinic";

// The live demo's own writes (ticket 10): cancel a test patient's appointment, reset the test
// clinic. Everything after a cancel is the real flow: it fires Medevio's webhook like the patient
// app does, and the run sends the offers.

/** `waiting`: the result comes later, from Medevio's webhook; the page waits for it. */
export type DemoNotice = { notice: string | null; waiting?: boolean };

const REFUSED: Record<DemoRefusal, string> = {
  "not-test-api": "Ukázka mění data jen v testovacím Medevio.",
  "not-test-clinic": "Ukázka mění data jen v testovací klinice.",
  "not-seeded": "Ukázka ruší termíny jen vymyšleným testovacím pacientům.",
};

async function allowed(): Promise<boolean> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  return cookieGrantsAccess(cookie, accessTokenFromEnv());
}

function medevio() {
  const config = medevioConfigFromEnv();
  return {
    client: createMedevioClient(config),
    write: demoWrite(config),
  };
}

/** "Zrušit" at an appointment in the calendar: any seeded patient's, on their behalf. */
export async function cancelAt(
  start: string,
  _previous: DemoNotice,
): Promise<DemoNotice> {
  if (!(await allowed())) return { notice: "Tato stránka je soukromá." };
  if (Number.isNaN(Date.parse(start))) return { notice: null };
  try {
    const { client, write } = medevio();
    const writeRefusal = refuseDemoWrite(write);
    if (writeRefusal) return { notice: REFUSED[writeRefusal] };
    const appointment = await findSeededAppointmentAt(client, start);
    if (!appointment) return { notice: REFUSED["not-seeded"] };
    const refusal = refuseDemoCancel({
      ...write,
      seededPatientIds: appointment.seededPatientIds,
      patientId: appointment.patientId,
    });
    if (refusal) return { notice: REFUSED[refusal] };
    await cancelOnPatientsBehalf(client, appointment);
    console.log(
      "Demo: cancelled a seeded appointment on the patient's behalf.",
    );
    refresh();
    // A type never offered frees its time quietly: nothing to wait for.
    const offered = (await runConfig()).eligibleTypeIds.includes(
      appointment.typeId,
    );
    return { notice: offered ? "Zrušeno." : null, waiting: offered };
  } catch (error) {
    console.error(
      "Demo cancel failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Nepovedlo se." };
  }
}

/**
 * "Poslat další vlnu" (ticket 05, second pass): a normal run in which every offered slot's next
 * wave is due now, so the demo need not wait the hour. Every other rule holds.
 */
export async function sendNextWave(_previous: DemoNotice): Promise<DemoNotice> {
  if (!(await allowed())) return { notice: "Tato stránka je soukromá." };
  try {
    const config = medevioConfigFromEnv();
    const refusal = refuseDemoWrite(demoWrite(config));
    if (refusal) return { notice: REFUSED[refusal] };
    const { sent } = await runFromEnv(
      { kind: "sweep", nextWaveNow: true },
      "Demo next wave",
    );
    refresh();
    // Sent offers show in the patients' pane; only an empty run needs saying.
    return { notice: sent ? null : "Není komu dál nabídnout." };
  } catch (error) {
    console.error(
      "Demo next wave failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Nepovedlo se." };
  }
}

/** "Reset": the test clinic back to its seeded start, for the next showing (ticket 10). */
export async function resetDemo(_previous: DemoNotice): Promise<DemoNotice> {
  if (!(await allowed())) return { notice: "Tato stránka je soukromá." };
  try {
    const config = medevioConfigFromEnv();
    const refusal = refuseDemoWrite(demoWrite(config));
    if (refusal) return { notice: REFUSED[refusal] };
    const deleted = await resetTestClinic(createMedevioClient(config), config);
    console.log(
      `Demo: reset the test clinic, ${deleted.deletedPatientRecords} patients deleted and seeded again.`,
    );
    refresh();
    return { notice: null };
  } catch (error) {
    console.error(
      "Demo reset failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Reset se nepovedl. Zkuste to za chvíli." };
  }
}
