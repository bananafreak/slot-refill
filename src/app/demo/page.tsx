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
import { SEED_PATIENTS } from "@/lib/seed/roster";
import { checkNow } from "../actions";
import { displayRows } from "../overview-display";
import { Private } from "../private";
import { cancelAppointment, cancelAt, prepareCycle } from "./actions";
import { CancelAt } from "./cancel-at";
import { DemoControls } from "./demo-controls";
import { DemoLive, WaveLoader } from "./demo-live";
import { Icon, type IconName } from "./line-icon";
import { OfferPreview } from "./offer-preview";
import "./demo.css";

// The live demo (ticket 10): the product case's simulation in three panes, fed by the test clinic.
// Behind the clinic link like the overview; every pane is read from Medevio on load.

export const metadata: Metadata = {
  title: "Živá ukázka · Uvolněné termíny",
  robots: { index: false, follow: false },
};

const CANCELLER = `${SEED_PATIENTS.freed.name} ${SEED_PATIENTS.freed.surname}`;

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
      <DemoLive arrival="" pages="" failed>
        <main>
          <h1>Ukázku se teď nepodařilo načíst. Zkouším to znovu…</h1>
        </main>
      </DemoLive>
    );
  }
  const { clinicName, calendarNames, demo, toCancel } = read;
  const rows = displayRows(demo.rows, (id) => calendarNames.get(id) ?? "");
  const days = byDay(demo.calendar);
  const { arrival, pages } = demoVersion(demo);
  return (
    <DemoLive arrival={arrival} pages={pages}>
      <main className="demo">
        <header className="overview-header">
          <p className="eyebrow">Živá ukázka · testovací klinika</p>
          <h1>{clinicName}</h1>
          <p className="demo-next">
            {toCancel
              ? `Ke zrušení: ${CANCELLER}, ${formatPragueSlot(toCancel.start)}.`
              : `${CANCELLER} nemá termín ke zrušení. Připravte další kolo.`}
          </p>
          <DemoControls
            canCancel={toCancel !== null}
            cancel={cancelAppointment}
            prepare={prepareCycle}
            check={checkNow}
          />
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
                          className={entry.kind}
                        >
                          <time>{formatPragueTime(entry.start)}</time>
                          <Icon name={ICON[entry.kind]} />
                          <span>
                            <strong>{entry.patient ?? "Volno"}</strong>
                            {entry.kind === "booked" ? null : (
                              <small>{label(entry)}</small>
                            )}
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
            <h2 id="pane-steps">Kroky rozšíření</h2>
            <p className="pane-sub">
              uvolněné termíny za poslední den · kroky po rozbalení
            </p>
            <WaveLoader />
            {rows.length === 0 ? (
              <p className="pane-empty">Zatím nic. Zrušte termín.</p>
            ) : (
              <ol className="demo-rows">
                {rows.map((row) => (
                  <li key={row.key}>
                    <details>
                      <summary>
                        <span className="row-slot">
                          <strong>{row.slot}</strong>
                          <small>{row.freedBy}</small>
                        </span>
                        <span
                          className={`row-result ${row.open ? "is-open" : "is-done"}`}
                        >
                          <Icon name={row.open ? "clock" : "check"} />
                          {row.result}
                        </span>
                        <span className="row-counts">
                          <Icon name="send" />
                          {row.offered} nabídnuto
                          {row.late ? ` · ${row.late} pozdě` : ""}
                        </span>
                      </summary>
                      <ol className="steps">
                        {row.steps.map((step, index) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
                          <li key={index}>
                            <time>{step.time}</time>
                            <span>{step.patient ?? ""}</span>
                            <span>{step.what}</span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  </li>
                ))}
              </ol>
            )}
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
