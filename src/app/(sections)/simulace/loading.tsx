import { SimulationView } from "./simulation-view";
import "./simulation.css";

// Shown at once on a move to the simulation, under the menu, until the page answers.

export default function SimulationLoading() {
  return <SimulationView streaming={false} />;
}
