"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { chosenTypes } from "@/lib/clinic-settings";
import { saveChoice } from "@/lib/eligible-choice";
import { loadSettings } from "./settings-data";

// "Uložit" on the settings tab (ticket 13): the clinic's switches become its eligible request
// types for every run from now on. Only the listed types change; the server reads them again
// rather than trust the ids the form sends.

export type SaveState = { notice: string | null };

export async function saveEligibleTypes(
  _previous: SaveState,
  form: FormData,
): Promise<SaveState> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) {
    return { notice: "Tato stránka je soukromá." };
  }
  try {
    const { clinicSlug, eligibleTypeIds, settings } = await loadSettings();
    const switchedOn = form
      .getAll("type")
      .filter((value): value is string => typeof value === "string");
    const chosen = chosenTypes(eligibleTypeIds, settings.rows, switchedOn);
    if (chosen.length === 0) {
      return {
        notice:
          "Nechte zapnutý aspoň jeden typ. Všechny nabídky zastaví administrátor rozšíření.",
      };
    }
    await saveChoice(clinicSlug, chosen, new Date());
    console.log(`Settings: ${chosen.length} eligible request types saved.`);
    refresh();
    return { notice: "Uloženo." };
  } catch (error) {
    // Medevio's and Blob's messages carry no key; log the message only.
    console.error(
      "Settings: not saved:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { notice: "Nepovedlo se uložit. Zkuste to za chvíli." };
  }
}
