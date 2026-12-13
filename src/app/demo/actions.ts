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
  demoWriteFromEnv,
  refuseDemoCancel,
  refuseDemoWrite,
} from "@/lib/demo/guard";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { formatPragueSlot } from "@/lib/prague-time";
import {
  cancelOnPatientsBehalf,
  findAppointmentToCancel,
} from "@/lib/seed/cancel";
import { bookNextToCancel } from "@/lib/seed/seed";

// The live demo's two buttons of its own (ticket 10). Everything after them is the real flow: the
// cancel fires Medevio's webhook like the patient app does, and the run sends the offers.

export type DemoNotice = { notice: string | null };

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
    write: demoWriteFromEnv(config),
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
      notice:
        `Termín ${formatPragueSlot(appointment.start)} je zrušený. ` +
        "Medevio pošle webhook a nabídky odejdou do pár vteřin; pak klikněte na Obnovit.",
    };
  } catch (error) {
    console.error(
      "Demo cancel failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Zrušení se teď nepovedlo. Zkuste to za chvíli." };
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
