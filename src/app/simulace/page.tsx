import type { Metadata } from "next";
import Link from "next/link";
import { FAKE_ASSUMPTIONS } from "@/lib/simulation/fake-medevio";
import {
  GAP_LABEL,
  runScenario,
  type ScenarioResult,
  VERDICT_LABEL,
} from "@/lib/simulation/report";
import { SCENARIOS } from "@/lib/simulation/scenarios";
import { PageIntro } from "../page-intro";
import "./simulation.css";

// The simulation's page (ticket 12): every scenario with its story, what the spec expects against
// what happened, the verdict and the timeline. Public, invented data only. It reads no cookie and
// no Medevio, so it is computed at build time from the same code it reports on and never drifts.
// No menu: the menu reads the clinic cookie and would make the page render on every request.

export const metadata: Metadata = {
  title: "Simulace · Medevio Connect",
};

export default async function SimulationPage() {
  const results: ScenarioResult[] = [];
  for (const scenario of SCENARIOS) results.push(await runScenario(scenario));
  const findings = results.filter((r) => r.verdict !== "match");
  const count = (verdict: ScenarioResult["verdict"]) =>
    results.filter((r) => r.verdict === verdict).length;

  return (
    <main className="simulation">
      <nav className="site-nav" aria-label="Menu">
        <Link href="/" className="site-nav-home">
          Medevio Connect
        </Link>
      </nav>
      <h1 className="visually-hidden">Simulace</h1>
      <PageIntro part="simulation" />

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

      <h2 className="sim-heading">Příběhy</h2>
      {results.map(scenario)}

      <section className="sim-assumptions" aria-labelledby="assumptions">
        <h2 id="assumptions">Předpoklady falešného Medevia</h2>
        <p>
          Chování nad rámec specifikace OpenAPI 1.0.46 a ověřených faktů ze
          zadání:
        </p>
        <ul>
          {FAKE_ASSUMPTIONS.map((assumption) => (
            <li key={assumption}>{assumption}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function scenario(result: ScenarioResult) {
  return (
    <article key={result.id} id={result.id} className="sim-scenario">
      <header>
        <h3>{result.title}</h3>
        <span className={`sim-verdict verdict-${result.verdict}`}>
          {VERDICT_LABEL[result.verdict]}
        </span>
      </header>
      <p className="sim-story">{result.story}</p>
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
    </article>
  );
}
