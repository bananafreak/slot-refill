import { Suspense } from "react";
import { PageIntro } from "@/app/page-intro";
import { FAKE_ASSUMPTIONS } from "@/lib/simulation/fake-medevio";
import { SCENARIOS } from "@/lib/simulation/scenarios";
import {
  Outcome,
  OutcomeSkeleton,
  Summary,
  SummarySkeleton,
  Verdict,
  VerdictSkeleton,
} from "./scenario-parts";

// The simulation's page: what needs no run (the intro, each scenario's title and story, the fake's
// assumptions) shows at once; the verdicts, checks and timelines stream in as the scenarios run.
// The loading state is the same page with only the grey blocks, so a move here shows it at once.
// The menu comes from the sections' layout.

export function SimulationView({ streaming }: { streaming: boolean }) {
  const later = (part: React.ReactNode, fallback: React.ReactNode) =>
    streaming ? <Suspense fallback={fallback}>{part}</Suspense> : fallback;
  return (
    <main className="simulation">
      <h1 className="visually-hidden">Simulace</h1>
      <PageIntro part="simulation" />
      {later(<Summary />, <SummarySkeleton />)}

      <h2 className="sim-heading">Příběhy</h2>
      {SCENARIOS.map((scenario, index) => (
        <article key={scenario.id} id={scenario.id} className="sim-scenario">
          <header>
            <h3>{scenario.title}</h3>
            {later(<Verdict index={index} />, <VerdictSkeleton />)}
          </header>
          <p className="sim-story">{scenario.story}</p>
          {later(<Outcome index={index} />, <OutcomeSkeleton />)}
        </article>
      ))}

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
