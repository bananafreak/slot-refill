import { Icon, type IconName } from "./line-icon";

// The line under the menu that says what the page shows, in the colour and icon of its card on the
// hub. One source for the page and its loading state, so both read the same.

type Part = "demo" | "clinic";

const INTRO: Record<Part, { icon: IconName; text: string }> = {
  demo: {
    icon: "play",
    text: "Testovací klinika s vymyšlenými pacienty. Zrušte v kalendáři termín: rozšíření ho nabídne pacientům s pozdějším termínem stejného typu požadavku a kdo první potvrdí, toho přesune. Další dva panely ukazují, co rozšíření udělalo a co pacientům přišlo.",
  },
  clinic: {
    icon: "chart",
    text: "Co rozšíření v klinice udělalo: kolik uvolněných termínů znovu obsadilo, jak rychle a co to stálo pacienty. Pod čísly je každý uvolněný termín na jednom řádku.",
  },
};

export function PageIntro({ part }: { part: Part }) {
  const { icon, text } = INTRO[part];
  return (
    <div className={`page-intro page-intro-${part}`}>
      <span className="page-intro-icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <p>{text}</p>
    </div>
  );
}
