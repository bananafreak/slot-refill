import { Icon } from "@/app/line-icon";
import type { RowDisplay } from "@/app/overview-display";
import { WaveLoader } from "./demo-live";

// The demo's trace (ticket 10): one line per freed slot with what matters at a glance, who freed
// which time, how many got it, who took it; the run's steps open under a line. Newest first, so a
// chain of moves reads down the table.

export function DemoTrace({ rows }: { rows: RowDisplay[] }) {
  return (
    <>
      <WaveLoader />
      {rows.length === 0 ? (
        <p className="pane-empty">Zatím nic. Zrušte termín v kalendáři.</p>
      ) : (
        <ul className="demo-trace">
          <li className="trace-columns" aria-hidden="true">
            <span>Termín · kdo ho uvolnil</span>
            <span>Nabídek</span>
            <span>Výsledek</span>
          </li>
          {rows.map((row) => (
            <li key={row.key}>
              <details>
                <summary>
                  <span>
                    <strong>{row.slot}</strong>
                    <small>{row.freedBy}</small>
                  </span>
                  <span>
                    {row.offered}
                    {row.late ? <small> · {row.late} pozdě</small> : null}
                  </span>
                  <span className={row.open ? "is-open" : "is-done"}>
                    <Icon name={row.open ? "clock" : "check"} />
                    {row.result}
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
        </ul>
      )}
    </>
  );
}
