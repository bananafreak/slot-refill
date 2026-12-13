"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { runFromEnv } from "@/lib/run/offer-run";

// "Zkontrolovat teď" (spec: story 9): the sweep on demand, the same run the schedule starts. It
// keeps going only with slots already offered and slots our moves freed (ADR-003).

export type CheckState = { notice: string | null };

export async function checkNow(_previous: CheckState): Promise<CheckState> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) {
    return { notice: "Tato stránka je soukromá." };
  }
  try {
    const { freedSlots, sent, failed } = await runFromEnv(
      { kind: "sweep" },
      "Check now",
    );
    refresh();
    return {
      notice:
        `Kontrola hotová. Uvolněné termíny: ${freedSlots}, ` +
        `odeslané nabídky: ${sent}` +
        (failed ? `, nepovedené kroky: ${failed}.` : "."),
    };
  } catch (error) {
    console.error(
      "Check now failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Kontrola se teď nepovedla. Zkuste to za chvíli." };
  }
}
