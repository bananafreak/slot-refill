import { cookies } from "next/headers";
import { PageIntro } from "@/app/page-intro";
import { Private } from "@/app/private";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { readClinicContext } from "@/lib/clinic-context";
import { clinicSettings } from "@/lib/clinic-settings";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { runConfigFromEnv } from "@/lib/run-config";
import { ClinicTabs } from "../clinic-tabs";

// The clinic's settings tab (ticket 11, step 2), read-only: every request type from Medevio,
// whether it is eligible, and its calendars. Only the access cookie opens it. Ticket 13 adds the
// switches.

export default async function ClinicSettings() {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) return <Private />;

  let settings: ReturnType<typeof clinicSettings>;
  try {
    const eligibleTypeIds = runConfigFromEnv().eligibleTypeIds;
    const { requestTypes, calendars } = await readClinicContext(
      createMedevioClient(medevioConfigFromEnv()),
    );
    settings = clinicSettings(requestTypes, calendars, eligibleTypeIds);
  } catch (error) {
    // MedevioError and config messages carry no key (the client redacts it); log the message only.
    console.error(
      "Settings: not loaded:",
      error instanceof Error ? error.message : "unknown error",
    );
    return (
      <main className="overview">
        <ClinicTabs current="settings" />
        <h1>Nastavení se teď nepodařilo načíst. Zkuste to za chvíli.</h1>
      </main>
    );
  }

  const { rows, unknownEligibleIds } = settings;
  return (
    <main className="overview">
      <h1 className="visually-hidden">Nastavení kliniky</h1>
      <ClinicTabs current="settings" />
      <PageIntro part="clinic-settings" />

      {unknownEligibleIds.length > 0 ? (
        <p className="settings-warning" role="note">
          Mezi povolenými typy {unknownEligibleIds.length === 1 ? "je" : "jsou"}{" "}
          {unknownEligibleIds.join(", ")}, ale klinika v Medeviu takový typ
          nemá.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="settings-note">
          Klinika v Medeviu nemá žádný typ požadavku.
        </p>
      ) : (
        <table className="settings-types">
          <thead>
            <tr>
              <th scope="col">Typ požadavku</th>
              <th scope="col">Povolený</th>
              <th scope="col">Kalendáře</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td className={row.eligible ? "eligible" : "not-eligible"}>
                  {row.eligible ? "Ano" : "Ne"}
                </td>
                <td
                  className={row.calendars.length ? undefined : "no-calendar"}
                >
                  {row.calendars.length
                    ? row.calendars.join(", ")
                    : "žádný kalendář"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
