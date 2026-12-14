import { Icon, type IconName } from "./line-icon";

// The line under the menu that says what the page shows, in the colour and icon of its card on the
// hub. One source for the page and its loading state, so both read the same. The clinic's
// settings tab is the clinic's part, in its colour and icon, with its own line.

type Part = "demo" | "clinic" | "clinic-settings" | "simulation";

const INTRO: Record<Part, { icon: IconName; text: string }> = {
  demo: {
    icon: "play",
    text: "Testovací klinika s vymyšlenými pacienty. Zrušte v kalendáři termín: rozšíření ho nabídne pacientům s pozdějším termínem stejného typu požadavku a kdo první potvrdí, toho přesune. Další dva panely ukazují, co rozšíření udělalo a co pacientům přišlo.",
  },
  clinic: {
    icon: "chart",
    text: "Co rozšíření v klinice udělalo: kolik uvolněných termínů znovu obsadilo, jak rychle a co to stálo pacienty. Pod čísly je každý uvolněný termín na jednom řádku.",
  },
  simulation: {
    icon: "flask",
    text: "Skutečný kód rozšíření proti vymyšlené klinice v paměti, se simulovaným časem. U každého příběhu je, co čeká zadání, co se opravdu stalo a jestli se to shoduje. Neshoda je nález, simulace sama nic neopravuje.",
  },
  "clinic-settings": {
    icon: "chart",
    text: "Typy požadavků kliniky z Medevia. Rozšíření nabízí uvolněné termíny jen u povolených typů, a to vždy ve stejném kalendáři. Povolené typy zatím mění administrátor.",
  },
};

const TONE: Record<Part, "demo" | "clinic" | "simulation"> = {
  demo: "demo",
  clinic: "clinic",
  "clinic-settings": "clinic",
  simulation: "simulation",
};

export function PageIntro({ part }: { part: Part }) {
  const { icon, text } = INTRO[part];
  return (
    <div className={`page-intro page-intro-${TONE[part]}`}>
      <span className="page-intro-icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <p>{text}</p>
    </div>
  );
}
