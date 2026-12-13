"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { offerLinkConfigFromEnv } from "@/lib/offer-link";
import { runOffers } from "@/lib/run/offer-run";
import { runConfigFromEnv } from "@/lib/run-config";

// "Zkontrolovat teď" (spec: story 9): the sweep on demand, the same run the schedule starts. It
// keeps going only with slots already offered and slots our moves freed (ADR-003).

export type CheckState = { notice: string | null };

export async function checkNow(_previous: CheckState): Promise<CheckState> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) {
    return { notice: "Tato stránka je soukromá." };
  }
  try {
    const medevio = createMedevioClient(medevioConfigFromEnv());
    const { plan, results } = await runOffers(
      medevio,
      runConfigFromEnv(),
      offerLinkConfigFromEnv(),
      { kind: "sweep" },
    );
    const sent = results.filter(
      (r) =>
        r.step.kind === "send-offer" &&
        (r.outcome === "done" || r.outcome === "undelivered"),
    ).length;
    const failed = results.filter((r) => r.outcome === "failed");
    for (const result of failed) {
      // Medevio's code and message; they carry no key (the client redacts it).
      console.error(`Check now: ${result.step.kind} failed:`, result.error);
    }
    refresh();
    return {
      notice:
        `Kontrola hotová. Uvolněné termíny: ${plan.freedSlots.length}, ` +
        `odeslané nabídky: ${sent}` +
        (failed.length ? `, nepovedené kroky: ${failed.length}.` : "."),
    };
  } catch (error) {
    console.error(
      "Check now failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Kontrola se teď nepovedla. Zkuste to za chvíli." };
  }
}
