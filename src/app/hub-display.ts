// The hub on the root (ticket 11): the product case and the simulation (ticket 12) are public; the
// live demo and the clinic open only with the cookie from the clinic link, and only then does a card
// say anything about the clinic.

export type HubAccess =
  | { kind: "locked" }
  | {
      kind: "open";
      /** From the run's settings; null when they do not load. */
      clinic: { stopped: boolean; eligibleTypes: number } | null;
      /** The live demo runs only over the test clinic (ticket 10). */
      demo: boolean;
    };

export type HubCard = {
  key: "spec" | "demo" | "clinic" | "simulation";
  title: string;
  text: string;
  /** Null when the card does not open for this visitor. */
  href: "/spec" | "/demo" | "/klinika" | "/simulace" | null;
  note?: string;
  status?: { label: string; tone: "running" | "stopped" };
};

const LOCKED = "Otevřete odkazem pro kliniku.";

export function hubCards(
  access: HubAccess,
): [HubCard, HubCard, HubCard, HubCard] {
  const open = access.kind === "open";
  const spec: HubCard = {
    key: "spec",
    title: "Product case",
    text: "Problém, řešení krok za krokem, okrajové případy a klikací simulace celého toku.",
    href: "/spec",
  };
  const demo: HubCard = {
    key: "demo",
    title: "Živá ukázka",
    text: "Zrušte termín vymyšlenému pacientovi testovací kliniky a sledujte nabídky, odpovědi a přesuny naživo.",
    href: open && access.demo ? "/demo" : null,
    note: !open
      ? LOCKED
      : access.demo
        ? undefined
        : "Běží jen nad testovací klinikou.",
  };
  const clinic: HubCard = {
    key: "clinic",
    title: "Klinika",
    text: "Co rozšíření přineslo a co stálo pacienty, jeden řádek na každý uvolněný termín.",
    href: open ? "/klinika" : null,
    note: open ? undefined : LOCKED,
    status:
      open && access.clinic
        ? {
            label: `${access.clinic.stopped ? "Zastaveno" : "Běží"} · ${typeCount(access.clinic.eligibleTypes)}`,
            tone: access.clinic.stopped ? "stopped" : "running",
          }
        : undefined,
  };
  const simulation: HubCard = {
    key: "simulation",
    title: "Simulace",
    text: "Dvacet příběhů kolem uvolněného termínu proti vymyšlené klinice: co čeká zadání, co rozšíření udělalo a kde se to liší.",
    href: "/simulace",
  };
  return [spec, demo, clinic, simulation];
}

/** "1 povolený typ", "2 povolené typy", "5 povolených typů". */
export function typeCount(n: number): string {
  if (n === 1) return "1 povolený typ";
  if (n >= 2 && n <= 4) return `${n} povolené typy`;
  return `${n} povolených typů`;
}
