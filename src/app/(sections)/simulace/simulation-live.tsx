"use client";

import { useEffect, useState } from "react";
import { Bar } from "@/app/skeleton";
import copy from "@/content/copy.cs.json";
import type { ScenarioOutcome } from "./outcome";

// The scenarios on the simulation's page: their titles and stories come with the page; each
// result arrives from the results endpoint as its scenario finishes, grey blocks until then.

export type ScenarioCard = { id: string; title: string; story: string };

export function SimulationLive({ scenarios }: { scenarios: ScenarioCard[] }) {
  const [outcomes, setOutcomes] = useState<(ScenarioOutcome | undefined)[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      const response = await fetch("/api/simulation", { signal: abort.signal });
      if (!response.ok || !response.body) throw new Error("No results");
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let rest = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop() ?? "";
        const arrived = lines
          .filter(Boolean)
          .map((line) => JSON.parse(line) as ScenarioOutcome);
        setOutcomes((before) => {
          const next = [...before];
          for (const outcome of arrived) next[outcome.index] = outcome;
          return next;
        });
      }
    })().catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, []);

  const ready = outcomes.filter(Boolean).length === scenarios.length;
  return (
    <>
      {failed ? (
        <p className="sim-gap">{copy.simulation.loadError}</p>
      ) : ready ? (
        <Summary
          scenarios={scenarios}
          outcomes={outcomes as ScenarioOutcome[]}
        />
      ) : (
        <div className="sim-summary" aria-busy="true">
          <Bar width="340px" height={22} />
        </div>
      )}

      <h2 className="sim-heading">{copy.simulation.scenarios}</h2>
      {scenarios.map((scenario, index) => {
        const outcome = outcomes[index];
        return (
          <article key={scenario.id} id={scenario.id} className="sim-scenario">
            <header>
              <h3>{scenario.title}</h3>
              {outcome ? (
                <span className={`sim-verdict verdict-${outcome.verdict}`}>
                  {outcome.verdictLabel}
                </span>
              ) : (
                <Bar width="64px" height={22} />
              )}
            </header>
            <p className="sim-story">{scenario.story}</p>
            {outcome ? (
              <Outcome outcome={outcome} />
            ) : failed ? null : (
              <div aria-busy="true">
                <Bar height={34} />
                <Bar height={34} />
                <Bar width="140px" />
              </div>
            )}
          </article>
        );
      })}
    </>
  );
}

function Summary({
  scenarios,
  outcomes,
}: {
  scenarios: ScenarioCard[];
  outcomes: ScenarioOutcome[];
}) {
  const count = (verdict: ScenarioOutcome["verdict"]) =>
    outcomes.filter((o) => o.verdict === verdict).length;
  const findings = outcomes.filter((o) => o.verdict !== "match");
  return (
    <>
      <p className="sim-summary">
        Scénáře: <b>{outcomes.length}</b> · shoda <b>{count("match")}</b> ·
        známá mezera <b>{count("known-gap")}</b> · neshoda{" "}
        <b>{count("mismatch")}</b>
      </p>
      {findings.length > 0 ? (
        <section className="sim-findings" aria-labelledby="findings">
          <h2 id="findings">Nálezy</h2>
          <ul>
            {findings.map((o) => {
              const scenario = scenarios[o.index];
              return (
                <li key={scenario?.id}>
                  <a href={`#${scenario?.id}`}>{scenario?.title}</a>
                  <span
                    className={`sim-verdict verdict-${o.gap?.bug ? "mismatch" : o.verdict}`}
                  >
                    {o.gap ? o.gap.label : o.verdictLabel}
                  </span>
                  {o.gap ? <p>{o.gap.text}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Outcome({ outcome }: { outcome: ScenarioOutcome }) {
  return (
    <>
      {outcome.gap ? (
        <p className="sim-gap">
          <b>{outcome.gap.label}:</b> {outcome.gap.text}
        </p>
      ) : null}
      {outcome.error ? (
        <p className="sim-gap">
          <b>Chyba běhu:</b> {outcome.error}
        </p>
      ) : null}
      <table className="sim-checks">
        <thead>
          <tr>
            <th scope="col">{copy.simulation.expected}</th>
            <th scope="col">{copy.simulation.actual}</th>
          </tr>
        </thead>
        <tbody>
          {outcome.checks.map((check) => (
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
        <summary>Průběh ({outcome.timeline.length} kroků)</summary>
        <ol>
          {outcome.timeline.map((line, index) => (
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
