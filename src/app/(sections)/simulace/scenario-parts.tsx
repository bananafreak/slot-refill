import { Bar } from "@/app/skeleton";
import {
  GAP_LABEL,
  type ScenarioResult,
  VERDICT_LABEL,
} from "@/lib/simulation/report";
import { allResults, resultAt } from "./results";

// The parts of the simulation's page that wait for the scenarios to run; each streams in on its
// own, with grey blocks in its shape until then.

export async function Summary() {
  const results = await allResults();
  const count = (verdict: ScenarioResult["verdict"]) =>
    results.filter((r) => r.verdict === verdict).length;
  const findings = results.filter((r) => r.verdict !== "match");
  return (
    <>
      <p className="sim-summary">
        {results.length} příběhů: <b>{count("match")}</b> shoda,{" "}
        <b>{count("known-gap")}</b> známá mezera, <b>{count("mismatch")}</b>{" "}
        neshoda.
      </p>
      {findings.length > 0 ? (
        <section className="sim-findings" aria-labelledby="findings">
          <h2 id="findings">Nálezy</h2>
          <ul>
            {findings.map((r) => (
              <li key={r.id}>
                <a href={`#${r.id}`}>{r.title}</a>
                <span
                  className={`sim-verdict verdict-${r.knownGap?.kind === "bug" ? "mismatch" : r.verdict}`}
                >
                  {r.knownGap
                    ? GAP_LABEL[r.knownGap.kind]
                    : VERDICT_LABEL[r.verdict]}
                </span>
                {r.knownGap ? <p>{r.knownGap.text}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export function SummarySkeleton() {
  return (
    <div className="sim-summary">
      <Bar width="340px" height={22} />
    </div>
  );
}

export async function Verdict({ index }: { index: number }) {
  const { verdict } = await resultAt(index);
  return (
    <span className={`sim-verdict verdict-${verdict}`}>
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

export function VerdictSkeleton() {
  return <Bar width="64px" height={22} />;
}

export async function Outcome({ index }: { index: number }) {
  const result = await resultAt(index);
  return (
    <>
      {result.knownGap ? (
        <p className="sim-gap">
          <b>{GAP_LABEL[result.knownGap.kind]}:</b> {result.knownGap.text}
        </p>
      ) : null}
      {result.error ? (
        <p className="sim-gap">
          <b>Chyba běhu:</b> {result.error}
        </p>
      ) : null}
      <table className="sim-checks">
        <thead>
          <tr>
            <th scope="col">Zadání čeká</th>
            <th scope="col">Stalo se</th>
          </tr>
        </thead>
        <tbody>
          {result.checks.map((check) => (
            <tr key={check.expected} className={check.ok ? "ok" : "off"}>
              <td>
                <span className="sim-mark" aria-hidden="true">
                  {check.ok ? "✓" : "✗"}
                </span>
                {check.expected}
              </td>
              <td>{check.ok ? "shoda" : check.actual}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="sim-timeline">
        <summary>Průběh ({result.timeline.length} kroků)</summary>
        <ol>
          {result.timeline.map((line, index) => (
            // The same text may repeat at the same minute; its place keeps it apart.
            // biome-ignore lint/suspicious/noArrayIndexKey: a timeline never reorders
            <li key={index}>
              <time>{line.at}</time>
              <span>{line.text}</span>
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}

export function OutcomeSkeleton() {
  return (
    <div aria-busy="true">
      <Bar height={34} />
      <Bar height={34} />
      <Bar width="140px" />
    </div>
  );
}
