import copy from "@/content/copy.cs.json";
import { Icon, type IconName } from "./line-icon";

// The line under the menu that says what the page shows, in the colour and icon of its card on the
// hub. One source for the page and its loading state, so both read the same. The clinic's
// settings tab is the clinic's part, in its colour and icon, with its own line.

type Part = "demo" | "clinic" | "clinic-settings" | "simulation";

const INTRO: Record<Part, { icon: IconName; title: string; text: string }> = {
  demo: {
    icon: "play",
    title: copy.hub.demoTitle,
    text: copy.intros.demo,
  },
  clinic: {
    icon: "chart",
    title: copy.hub.clinicTitle,
    text: copy.intros.clinic,
  },
  simulation: {
    icon: "flask",
    title: copy.hub.simulationTitle,
    text: copy.intros.simulation,
  },
  "clinic-settings": {
    icon: "chart",
    title: "Nastavení kliniky",
    text: copy.intros.clinicSettings,
  },
};

const TONE: Record<Part, "demo" | "clinic" | "simulation"> = {
  demo: "demo",
  clinic: "clinic",
  "clinic-settings": "clinic",
  simulation: "simulation",
};

export function PageIntro({ part }: { part: Part }) {
  const { icon, title, text } = INTRO[part];
  return (
    <div className={`page-intro page-intro-${TONE[part]}`}>
      <span className="page-intro-icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <div>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </div>
  );
}
