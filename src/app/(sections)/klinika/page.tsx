import type { Metadata } from "next";
import { cookies } from "next/headers";
import { displayOverview, type Tile } from "@/app/overview-display";
import { PageIntro } from "@/app/page-intro";
import { Private } from "@/app/private";
import copy from "@/content/copy.cs.json";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { readClinicContext, shownCalendarNames } from "@/lib/clinic-context";
import { demoWrite, refuseDemoWrite } from "@/lib/demo/guard";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { buildOverview } from "@/lib/overview/overview";
import { formatPragueDate, formatPragueDateTime } from "@/lib/prague-time";
import { readHistory } from "@/lib/run/read-history";
import { runConfig } from "@/lib/run-config";
import { TONED_TYPE_IDS } from "@/lib/seed/roster";
import { toneStyle, typeTones } from "@/lib/type-tones";
import { ClinicTabs } from "./clinic-tabs";
import { SlotTable } from "./slot-table";

// The clinic's overview (ticket 07), moved off the root for the hub (ticket 11). Only the access
// cookie from the secret link opens it; without one the page says nothing about the clinic. Everything is derived from Medevio on each load
// (ADR-004): the clinic, the trace since the switch-on and its numbers.

export const metadata: Metadata = { title: "Klinika" };

export default async function ClinicOverview() {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) return <Private />;

  const now = new Date();
  let loaded: Awaited<ReturnType<typeof load>>;
  try {
    loaded = await load(now);
  } catch (error) {
    // MedevioError and config messages carry no key (the client redacts it); log the message only.
    console.error(
      "Overview: not loaded:",
      error instanceof Error ? error.message : "unknown error",
    );
    return (
      <main className="overview">
        <ClinicTabs current="overview" />
        <h1>{copy.clinic.loadError}</h1>
      </main>
    );
  }
  const { stopped, since, types, lastActionAt, display } = loaded;
  return (
    <main className="overview">
      <header className="overview-header">
        <ClinicTabs current="overview" />
        <PageIntro part="clinic" />
        <dl className="status">
          <div>
            <dt>Stav</dt>
            <dd className={stopped ? "status-stopped" : "status-running"}>
              {stopped ? "Zastaveno" : "Běží"}
            </dd>
          </div>
          <div>
            <dt>Poslední krok</dt>
            <dd>
              {lastActionAt
                ? formatPragueDateTime(lastActionAt)
                : "zatím žádný"}
            </dd>
          </div>
          <div>
            <dt>Počítáno od</dt>
            <dd>{formatPragueDate(since.toISOString())}</dd>
          </div>
          <div>
            <dt>Povolené typy</dt>
            <dd>
              <ul className="eligible-types">
                {types.map((t) => (
                  <li key={t.id} className="type-tag" style={toneStyle(t.tone)}>
                    {t.name}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        </dl>
      </header>

      <section aria-label="Co to přineslo" className="tiles">
        {display.value.map(tile)}
      </section>
      <section aria-label="Co to stálo pacienty" className="tiles tiles-burden">
        {display.burden.map(tile)}
      </section>

      <SlotTable rows={display.rows} />
    </main>
  );
}

async function load(now: Date) {
  const config = await runConfig();
  const medevioConfig = medevioConfigFromEnv();
  const medevio = createMedevioClient(medevioConfig);
  const [clinic, context] = await Promise.all([
    medevio.clinic(),
    readClinicContext(medevio),
  ]);
  // Everything since the switch-on (ACTIVE_SINCE): nothing before it is the extension's.
  const since = config.activeSince;
  const history = await readHistory(
    medevio,
    context,
    clinic.id,
    config,
    since,
    now,
  );
  const overview = buildOverview(history);
  const calendars = shownCalendarNames(context.calendars);
  // The test clinic colours its types as the demo does; another clinic only the eligible ones.
  const testClinic = refuseDemoWrite(demoWrite(medevioConfig)) === null;
  const tones = typeTones(
    context.requestTypes.map((t) => t.id),
    testClinic ? TONED_TYPE_IDS : config.eligibleTypeIds,
  );
  return {
    stopped: config.stopped,
    since,
    types: context.requestTypes
      .filter((t) => config.eligibleTypeIds.includes(t.id))
      .map((t) => ({ id: t.id, name: t.name, tone: tones.get(t.id) })),
    lastActionAt: overview.lastActionAt,
    display: displayOverview(overview, (id) => calendars.get(id) ?? ""),
  };
}

function tile({ label, value, note }: Tile) {
  return (
    <div key={label} className="tile">
      <span className="tile-label">{label}</span>
      <strong>{value}</strong>
      {note ? <small>{note}</small> : null}
    </div>
  );
}
