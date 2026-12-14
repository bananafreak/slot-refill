import { cookies } from "next/headers";
import Link from "next/link";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { readClinicContext } from "@/lib/clinic-context";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { buildOverview } from "@/lib/overview/overview";
import { formatPragueDateTime } from "@/lib/prague-time";
import { readHistory } from "@/lib/run/read-history";
import { runConfigFromEnv } from "@/lib/run-config";
import { displayOverview, type Tile } from "../overview-display";
import { PageIntro } from "../page-intro";
import { Private } from "../private";
import { SiteNav } from "../site-nav";
import { SlotTable } from "./slot-table";

// The clinic's overview (ticket 07), moved off the root for the hub (ticket 11). Only the access
// cookie from the secret link opens it; without one the page says nothing about the clinic. Everything is derived from Medevio on each load
// (ADR-004): the clinic, the trace of the chosen period and its numbers.

const PERIODS = [7, 30, 90] as const;
const DAY = 24 * 60 * 60_000;

export default async function ClinicOverview({
  searchParams,
}: PageProps<"/klinika">) {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) return <Private />;

  const asked = Number((await searchParams).obdobi);
  const days = PERIODS.find((p) => p === asked) ?? 30;
  const now = new Date();
  let loaded: Awaited<ReturnType<typeof load>>;
  try {
    loaded = await load(days, now);
  } catch (error) {
    // MedevioError and config messages carry no key (the client redacts it); log the message only.
    console.error(
      "Overview: not loaded:",
      error instanceof Error ? error.message : "unknown error",
    );
    return (
      <main>
        <SiteNav current="clinic" />
        <h1>Přehled se teď nepodařilo načíst. Zkuste to za chvíli.</h1>
      </main>
    );
  }
  const { stopped, since, types, lastActionAt, display } = loaded;
  return (
    <main className="overview">
      <SiteNav current="clinic" />
      <header className="overview-header">
        <h1 className="visually-hidden">Klinika</h1>
        <PageIntro tone="clinic">
          Co rozšíření v klinice udělalo: kolik uvolněných termínů znovu
          obsadilo, jak rychle a co to stálo pacienty. Pod čísly je každý
          uvolněný termín na jednom řádku.
        </PageIntro>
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
            <dt>Povolené typy</dt>
            <dd>{types.join(", ")}</dd>
          </div>
        </dl>
      </header>

      <nav className="periods" aria-label="Období">
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/klinika?obdobi=${p}`}
            aria-current={p === days ? "page" : undefined}
          >
            {p} dní
          </Link>
        ))}
        <span>od {formatPragueDateTime(since.toISOString())}</span>
      </nav>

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

async function load(days: number, now: Date) {
  const config = runConfigFromEnv();
  const medevioConfig = medevioConfigFromEnv();
  const medevio = createMedevioClient(medevioConfig);
  const [clinic, context] = await Promise.all([
    medevio.clinic(),
    readClinicContext(medevio),
  ]);
  // Nothing before the switch-on counts (ACTIVE_SINCE).
  const since = new Date(
    Math.max(now.getTime() - days * DAY, config.activeSince.getTime()),
  );
  const history = await readHistory(
    medevio,
    context,
    clinic.id,
    config,
    since,
    now,
  );
  const overview = buildOverview(history);
  const calendars = new Map(context.calendars.map((c) => [c.id, c.name]));
  return {
    stopped: config.stopped,
    since,
    types: context.requestTypes
      .filter((t) => config.eligibleTypeIds.includes(t.id))
      .map((t) => t.name),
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
