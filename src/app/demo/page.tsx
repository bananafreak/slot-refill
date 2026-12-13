import type { Metadata } from "next";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import type { CalendarEntry } from "@/lib/demo/demo";
import { demoWriteFromEnv, refuseDemoWrite } from "@/lib/demo/guard";
import { readDemo } from "@/lib/demo/read-demo";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";
import { WINDOW_DAYS } from "@/lib/planner/freed-slots";
import { formatPragueDateTime, formatPragueSlot } from "@/lib/prague-time";
import { runConfigFromEnv } from "@/lib/run-config";
import { SEED_PATIENTS } from "@/lib/seed/roster";
import { checkNow } from "../actions";
import { displayRows } from "../overview-display";
import { Private } from "../private";
import { cancelAppointment, prepareCycle } from "./actions";
import { DemoControls } from "./demo-controls";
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
    if (refuseDemoWrite(demoWriteFromEnv(config))) {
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
    return (
      <main>
        <h1>Ukázku se teď nepodařilo načíst. Zkuste to za chvíli.</h1>
      </main>
    );
  }
  const { clinicName, calendarNames, demo, toCancel } = read;
  const rows = displayRows(demo.rows, (id) => calendarNames.get(id) ?? "");
  return (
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
          {demo.calendar.length === 0 ? (
            <p className="pane-empty">Žádné termíny.</p>
          ) : (
            <ul className="demo-calendar">
              {demo.calendar.map((entry) => (
                <li key={`${entry.start}-${entry.kind}`} className={entry.kind}>
                  <time>{formatPragueSlot(entry.start)}</time>
                  <span>{entry.patient ?? "volno"}</span>
                  <small>{label(entry)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="pane" aria-labelledby="pane-steps">
          <h2 id="pane-steps">Kroky rozšíření</h2>
          <p className="pane-sub">uvolněné termíny za poslední den</p>
          {rows.length === 0 ? (
            <p className="pane-empty">Zatím nic. Zrušte termín.</p>
          ) : (
            <ol className="demo-rows">
              {rows.map((row) => (
                <li key={row.key}>
                  <p>
                    <strong>{row.slot}</strong> · {row.freedBy}
                  </p>
                  <p className={row.open ? "result-open" : undefined}>
                    {row.result}
                  </p>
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
          {demo.offers.length === 0 ? (
            <p className="pane-empty">Zatím žádná nabídka s platným odkazem.</p>
          ) : (
            <ul className="demo-phones">
              {demo.offers.map((offer) => (
                <li key={offer.path}>
                  <p>
                    <strong>{offer.patient}</strong>{" "}
                    <small>nabídka {formatPragueDateTime(offer.sentAt)}</small>
                  </p>
                  <iframe
                    // Each page reads the clinic: only the ones scrolled to load.
                    loading="lazy"
                    src={offer.path}
                    title={`Nabídka pro ${offer.patient}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

function label(entry: CalendarEntry): string {
  switch (entry.kind) {
    case "booked":
      return "objednán";
    case "moved-here":
      return "přesunut sem dřív";
    case "freed":
      return entry.offered
        ? `uvolněno, nabízí se (${entry.offered})`
        : "uvolněno, čeká na nabídku";
  }
}
