import type { Metadata } from "next";
import { SimulationView } from "./simulation-view";
import "./simulation.css";

// The simulation's page (ticket 12): every scenario with its story, what the spec expects against
// what happened, the verdict and the timeline. Public, invented data only. It sits under the
// sections' menu, which reads the access cookie, so it renders per request; the results are run
// once per server process (results.ts) and stream in on the first visit.

export const metadata: Metadata = {
  title: "Simulace · Medevio Connect",
};

export default function SimulationPage() {
  return <SimulationView streaming />;
}
