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
import { formatPragueSlot } from "@/lib/prague-time";
import { runConfigFromEnv } from "@/lib/run-config";
import {
  cancelOnPatientsBehalf,
  findAppointmentToCancel,
  findSeededAppointmentAt,
} from "@/lib/seed/cancel";
import { bookNextToCancel } from "@/lib/seed/seed";

// The live demo's two buttons of its own (ticket 10). Everything after them is the real flow: the
// cancel fires Medevio's webhook like the patient app does, and the run sends the offers.

/** `waiting`: the result comes later, from Medevio's webhook; the page waits for it. */
export type DemoNotice = { notice: string | null; waiting?: boolean };

const REFUSED: Record<DemoRefusal, string> = {
  "not-test-api": "Ukázka ruší termíny jen v testovacím Medevio.",
  "not-test-clinic": "Ukázka ruší termíny jen v testovací klinice.",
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

/** "Pacient zruší termín": the seeded patient's appointment, cancelled on her behalf. */
export async function cancelAppointment(
  _previous: DemoNotice,
): Promise<DemoNotice> {
  if (!(await allowed())) return { notice: "Tato stránka je soukromá." };
  try {
    const { client, write } = medevio();
    const writeRefusal = refuseDemoWrite(write);
    if (writeRefusal) return { notice: REFUSED[writeRefusal] };
    const appointment = await findAppointmentToCancel(client);
    if (!appointment) {
      return { notice: "Není co zrušit. Nejdřív připravte další kolo." };
    }
    const refusal = refuseDemoCancel({
      ...write,
      seededPatientIds: appointment.seededPatientIds,
      patientId: appointment.patientId,
    });
    if (refusal) return { notice: REFUSED[refusal] };
    await cancelOnPatientsBehalf(client, appointment);
    console.log(
      "Demo: cancelled the seeded appointment on the patient's behalf.",
    );
    refresh();
    return {
      notice: `Termín ${formatPragueSlot(appointment.start)} je zrušený. Nabídky se objeví za pár vteřin.`,
      waiting: true,
    };
  } catch (error) {
    console.error(
      "Demo cancel failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Zrušení se teď nepovedlo. Zkuste to za chvíli." };
  }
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
    const appointment = await findSeededAppointmentAt(
      client,
      start,
      runConfigFromEnv().eligibleTypeIds,
    );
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
    return { notice: "Zrušeno.", waiting: true };
  } catch (error) {
    console.error(
      "Demo cancel failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Nepovedlo se." };
  }
}

/** "Připravit další kolo": the seed's one rule per cycle, a new appointment to cancel. */
export async function prepareCycle(_previous: DemoNotice): Promise<DemoNotice> {
  if (!(await allowed())) return { notice: "Tato stránka je soukromá." };
  try {
    const { client, write } = medevio();
    const refusal = refuseDemoWrite(write);
    if (refusal) return { notice: REFUSED[refusal] };
    const next = await bookNextToCancel(client);
    if (!next) {
      return { notice: "Testovací pacienti chybí. Spusťte pnpm seed --write." };
    }
    refresh();
    return {
      notice: next.booked
        ? `Další kolo je připravené: termín ke zrušení ${formatPragueSlot(next.start)}.`
        : `Termín ke zrušení už je: ${formatPragueSlot(next.start)}.`,
    };
  } catch (error) {
    console.error(
      "Demo prepare failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Další kolo se teď nepodařilo připravit." };
  }
}
