import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageIntro } from "@/app/page-intro";
import { Private } from "@/app/private";
import copy from "@/content/copy.cs.json";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { formatPragueDateTime } from "@/lib/prague-time";
import { ClinicTabs } from "../clinic-tabs";
import { saveEligibleTypes } from "./actions";
import { loadSettings } from "./settings-data";
import { TypeSwitches } from "./type-switches";

// The clinic's settings tab (tickets 11 and 13): a switch per request type with a calendar, saved
// by the clinic itself. Only the access cookie opens it.

export const metadata: Metadata = { title: "Nastavení kliniky" };

export default async function ClinicSettings() {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) return <Private />;

  let loaded: Awaited<ReturnType<typeof loadSettings>>;
  try {
    loaded = await loadSettings();
  } catch (error) {
    // MedevioError and config messages carry no key (the client redacts it); log the message only.
    console.error(
      "Settings: not loaded:",
      error instanceof Error ? error.message : "unknown error",
    );
    return (
      <main className="overview">
        <ClinicTabs current="settings" />
        <h1>{copy.clinic.settingsError}</h1>
      </main>
    );
  }

  const { rows, unknownEligibleIds, showCalendars } = loaded.settings;
  const changed = loaded.changedAt
    ? `Naposledy změněno ${formatPragueDateTime(loaded.changedAt.toISOString())}.`
    : "Zatím nezměněno: platí výchozí nastavení.";
  return (
    <main className="overview">
      <ClinicTabs current="settings" />
      <PageIntro part="clinic-settings" />

      {unknownEligibleIds.length > 0 ? (
        <p className="settings-warning" role="note">
          Mezi povolenými typy {unknownEligibleIds.length === 1 ? "je" : "jsou"}{" "}
          {unknownEligibleIds.join(", ")}, ale klinika v Medevio takový typ
          nemá.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="settings-note">{copy.clinic.noTypes}</p>
      ) : (
        <TypeSwitches
          rows={rows}
          showCalendars={showCalendars}
          changed={changed}
          save={saveEligibleTypes}
        />
      )}
    </main>
  );
}
