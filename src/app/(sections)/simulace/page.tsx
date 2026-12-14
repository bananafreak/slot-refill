import type { Metadata } from "next";
import { PageIntro } from "@/app/page-intro";
import copy from "@/content/copy.cs.json";
import { FAKE_ASSUMPTIONS } from "@/lib/simulation/fake-medevio";
import { SCENARIOS } from "@/lib/simulation/scenarios";
import { SimulationLive } from "./simulation-live";
import "./simulation.css";

// The simulation's page (ticket 12): every scenario with its story, what the spec expects against
// what happened, the verdict and the timeline. Public, invented data only. The page itself runs
// nothing, so it shows at once under the menu; the browser then reads the results from the
// results endpoint, which runs them once per server process and sends each as it finishes.

export const metadata: Metadata = {
  title: "Simulace · Medevio Connect",
};

export default function SimulationPage() {
  return (
    <main className="simulation">
      <h1 className="visually-hidden">Simulace</h1>
      <PageIntro part="simulation" />
      <SimulationLive
        scenarios={SCENARIOS.map(({ id, title, story }) => ({
          id,
          title,
          story,
        }))}
      />
      <section className="sim-assumptions" aria-labelledby="assumptions">
        <h2 id="assumptions">{copy.simulation.assumptionsTitle}</h2>
        <p>
          {copy.simulation.assumptionsLead}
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
