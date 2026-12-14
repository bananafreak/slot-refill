import type { Metadata } from "next";
import { cookies } from "next/headers";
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
import { runConfigFromEnv } from "@/lib/run-config";
import { Icon, type IconName } from "../line-icon";
import { displayRows } from "../overview-display";
import { PageIntro } from "../page-intro";
import { Private } from "../private";
import { SiteNav } from "../site-nav";
import { cancelAt, resetDemo } from "./actions";
import { CancelAt } from "./cancel-at";
import { ResetDemo } from "./demo-controls";
import { DemoLive } from "./demo-live";
import { DemoTrace } from "./demo-trace";
import { OfferPreview } from "./offer-preview";
import "./demo.css";

// The live demo (ticket 10): the product case's simulation in three panes, fed by the test clinic.
// Behind the clinic link like the overview; every pane is read from Medevio on load.

export const metadata: Metadata = {
  title: "Živá ukázka · Uvolněné termíny",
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
          <SiteNav current="demo" />
          <h1>Živá ukázka běží jen nad testovací klinikou.</h1>
        </main>
      );
    }
    read = await readDemo(
      createMedevioClient(config),
      runConfigFromEnv(),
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
          <SiteNav current="demo" />
          <h1>Ukázku se teď nepodařilo načíst. Zkouším to znovu…</h1>
        </main>
      </DemoLive>
    );
  }
  const { calendarNames, typeNames, demo } = read;
  const typeName = (id: string | null) => (id && typeNames.get(id)) ?? "";
  const rows = displayRows(demo.rows, (id) => calendarNames.get(id) ?? "");
  const days = byDay(demo.calendar);
  const { arrival } = demoVersion(demo);
  return (
    <DemoLive arrival={arrival}>
      <main className="demo">
        <SiteNav current="demo" />
        <header className="demo-header">
          <h1 className="visually-hidden">Živá ukázka</h1>
          <PageIntro tone="demo">
            Testovací klinika s vymyšlenými pacienty. Zrušte v kalendáři termín:
            rozšíření ho nabídne pacientům s pozdějším termínem stejného typu
            požadavku a kdo první potvrdí, toho přesune. Další dva panely
            ukazují, co rozšíření udělalo a co pacientům přišlo.
          </PageIntro>
          <ResetDemo reset={resetDemo} pristine={read.pristine} />
        </header>

        <div className="demo-grid">
          <section className="pane" aria-labelledby="pane-calendar">
            <h2 id="pane-calendar">Kalendář kliniky</h2>
            <p className="pane-sub">
              {[...new Set(calendarNames.values())].join(", ")} · povolené typy,{" "}
              {WINDOW_DAYS} dní dopředu
            </p>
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
                        >
                          <time>{formatPragueTime(entry.start)}</time>
                          <Icon
                            name={entry.offerable ? ICON[entry.kind] : "lock"}
                          />
                          <span>
                            <strong>{entry.patient ?? "Volno"}</strong>
                            <small>
                              {[typeName(entry.typeId), label(entry)]
                                .filter(Boolean)
                                .join(" · ")}
                            </small>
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
            <h2 id="pane-steps">Co rozšíření udělalo</h2>
            <p className="pane-sub">
              uvolněné termíny za poslední den · kroky po kliknutí
            </p>
            <DemoTrace rows={rows} />
          </section>

          <section className="pane" aria-labelledby="pane-patients">
            <h2 id="pane-patients">Pacienti s nabídkou</h2>
            <p className="pane-sub">
              stránka z odkazu ve zprávě, jak ji vidí pacient
            </p>
            <OfferPreview
              offers={demo.offers.map((offer) => ({
                patient: offer.patient,
                path: offer.path,
                sent: formatPragueTime(offer.sentAt),
                state: offer.state,
                type: typeName(offer.typeId),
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
        : "uvolněno · čeká na nabídku";
  }
}
