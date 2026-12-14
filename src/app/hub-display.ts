import copy from "@/content/copy.cs.json";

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

const LOCKED = copy.hub.locked;

export function hubCards(
  access: HubAccess,
): [HubCard, HubCard, HubCard, HubCard] {
  const open = access.kind === "open";
  const spec: HubCard = {
    key: "spec",
    title: copy.hub.specTitle,
    text: copy.hub.specText,
    href: "/spec",
  };
  const demo: HubCard = {
    key: "demo",
    title: copy.hub.demoTitle,
    text: copy.hub.demoText,
    href: open && access.demo ? "/demo" : null,
    note: !open
      ? LOCKED
      : access.demo
        ? undefined
        : copy.hub.testOnly,
  };
  const clinic: HubCard = {
    key: "clinic",
    title: copy.hub.clinicTitle,
    text: copy.hub.clinicText,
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
    title: copy.hub.simulationTitle,
    text: copy.hub.simulationText,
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
