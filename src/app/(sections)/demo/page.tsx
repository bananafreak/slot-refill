import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { CSSProperties } from "react";
import { Icon, type IconName } from "@/app/line-icon";
import { displayRows } from "@/app/overview-display";
import { PageIntro } from "@/app/page-intro";
import { Private } from "@/app/private";
import copy from "@/content/copy.cs.json";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import type { CalendarEntry } from "@/lib/demo/demo";
import { demoWrite, refuseDemoWrite } from "@/lib/demo/guard";
import { demoVersion } from "@/lib/demo/live";
import { readDemo } from "@/lib/demo/read-demo";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { WINDOW_DAYS } from "@/lib/planner/freed-slots";
import {
  formatPragueSlot,
  formatPragueTime,
  formatPragueWeekday,
} from "@/lib/prague-time";
import { runConfig } from "@/lib/run-config";
import { cancelAt, resetDemo, sendNextWave } from "./actions";
import { CancelAt } from "./cancel-at";
import { NextWave, ResetDemo } from "./demo-controls";
import { DemoLive } from "./demo-live";
import { DemoTrace } from "./demo-trace";
import { OfferPreview } from "./offer-preview";
import "./demo.css";

// The live demo (ticket 10): the product case's simulation in three panes, fed by the test clinic.
// Behind the clinic link like the overview; every pane is read from Medevio on load.

export const metadata: Metadata = {
  title: "Živá ukázka",
  robots: { index: false, follow: false },
};

export default async function DemoPage() {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) return <Private />;

  let read: Awaited<ReturnType<typeof readDemo>>;
  try {
    const config = medevioConfigFromEnv();
    // The panes open patients' offer links: never outside the test clinic.
    if (refuseDemoWrite(demoWrite(config))) {
      return (
        <main>
          <h1>{copy.demo.testOnly}</h1>
        </main>
      );
    }
    read = await readDemo(
      createMedevioClient(config),
      await runConfig(),
      new Date(),
    );
  } catch (error) {
    console.error(
      "Demo: not loaded:",
      error instanceof Error ? error.message : "unknown error",
    );
    // Keeps reading, less often: one failed read must not end a live demo.
    return (
      <DemoLive arrival="" failed>
        <main>
          <h1>{copy.demo.loadError}</h1>
        </main>
      </DemoLive>
    );
  }
  const { calendarNames, typeNames, eligibleTypeIds, demo } = read;
  const typeName = (id: string | null) => (id && typeNames.get(id)) ?? "";
  // One colour per request type, the same in every pane: the types the demo shows, in the clinic's
  // order, so they never share a colour however many types the clinic has, and keep it between
  // reads.
  const shown = new Set([
    ...eligibleTypeIds,
    ...[...demo.calendar, ...demo.offers].map((i) => i.typeId),
  ]);
  const typeOrder = [...typeNames.keys()].filter((id) => shown.has(id));
  const eligibleShown = typeOrder.filter((id) => eligibleTypeIds.includes(id));
  const typeTone = (id: string | null) => {
    const index = id ? typeOrder.indexOf(id) : -1;
    return (
      index < 0 ? {} : { "--type": `var(--type-${index % TYPE_TONES})` }
    ) as CSSProperties;
  };
  const rows = displayRows(demo.rows, (id) => calendarNames.get(id) ?? "");
  const days = byDay(demo.calendar);
  const { arrival } = demoVersion(demo);
  return (
    <DemoLive arrival={arrival}>
      <main className="demo">
        <header className="demo-header">
          <PageIntro part="demo" />
          <ResetDemo reset={resetDemo} pristine={read.pristine}>
            <NextWave send={sendNextWave} disabled={read.pristine} />
          </ResetDemo>
        </header>

        <div className="demo-grid">
          <section className="pane" aria-labelledby="pane-calendar">
            <h2 id="pane-calendar">
              <Icon name="freed" />
              Kalendář kliniky
            </h2>
            <p className="pane-sub">
              {calendarNames.size
                ? `${[...new Set(calendarNames.values())].join(", ")} · `
                : null}
              {WINDOW_DAYS} dní dopředu, povolené typy:
            </p>
            <ul className="eligible-types">
              {eligibleShown.map((id) => (
                <li key={id} className="type-tag" style={typeTone(id)}>
                  {typeName(id)}
                </li>
              ))}
            </ul>
            {days.length === 0 ? (
              <p className="pane-empty">Žádné termíny.</p>
            ) : (
              <div className="demo-calendar">
                {days.map(({ day, entries }) => (
                  <section key={day} aria-label={day}>
                    <h3>{day}</h3>
                    <ul>
                      {entries.map((entry) => (
                        <li
                          key={`${entry.start}-${entry.kind}`}
                          className={
                            entry.offerable
                              ? entry.kind
                              : `${entry.kind} never-offered`
                          }
                          style={typeTone(entry.typeId)}
                        >
                          <time>{formatPragueTime(entry.start)}</time>
                          <span className="entry-body">
                            <strong>{entry.patient ?? "Volno"}</strong>
                            {typeName(entry.typeId) ? (
                              <span className="type-tag">
                                {typeName(entry.typeId)}
                              </span>
                            ) : null}
                            {label(entry) ? (
                              <small className="entry-state">
                                <Icon
                                  name={
                                    entry.offerable ? ICON[entry.kind] : "lock"
                                  }
                                />
                                {label(entry)}
                              </small>
                            ) : null}
                          </span>
                          {entry.cancellable ? (
                            <CancelAt
                              action={cancelAt.bind(null, entry.start)}
                              label={`${entry.patient ?? ""}, ${formatPragueSlot(entry.start)}`}
                            />
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </section>

          <section className="pane" aria-labelledby="pane-steps">
            <h2 id="pane-steps">
              <Icon name="move" />
              {copy.demo.stepsTitle}
            </h2>
            <p className="pane-sub">{copy.demo.stepsLead}</p>
            <DemoTrace rows={rows} />
          </section>

          <section className="pane" aria-labelledby="pane-patients">
            <h2 id="pane-patients">
              <Icon name="user" />
              Pacienti s nabídkou
            </h2>
            <p className="pane-sub">{copy.demo.patientsLead}</p>
            <OfferPreview
              offers={demo.offers.map((offer) => ({
                patient: offer.patient,
                path: offer.path,
                sent: formatPragueTime(offer.sentAt),
                state: offer.state,
                type: typeName(offer.typeId),
                tone: typeTone(offer.typeId),
                appointment: offer.appointment
                  ? `${offer.state === "moved" ? "nový termín" : "dosavadní termín"} ${formatPragueSlot(offer.appointment)}`
                  : "bez termínu",
              }))}
            />
          </section>
        </div>
      </main>
    </DemoLive>
  );
}

/** The type colours `--type-0` and on in the demo's styles. */
const TYPE_TONES = 6;

const ICON: Record<CalendarEntry["kind"], IconName> = {
  booked: "user",
  "moved-here": "move",
  freed: "freed",
};

/** The calendar by day, in order: a day heading over its times. */
function byDay(entries: CalendarEntry[]) {
  const days: { day: string; entries: CalendarEntry[] }[] = [];
  for (const entry of entries) {
    const day = formatPragueWeekday(entry.start);
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

function label(entry: CalendarEntry): string {
  if (!entry.offerable) {
    return entry.kind === "freed"
      ? "uvolněno · tento typ se nenabízí"
      : "nelze nabídnout";
  }
  switch (entry.kind) {
    case "booked":
      return "";
    case "moved-here":
      return "přesunut sem z pozdějšího termínu";
    case "freed":
      return entry.offered
        ? `uvolněno · nabídek: ${entry.offered}`
        : "uvolněno · bez nabídky";
  }
}
