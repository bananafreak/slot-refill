import type { Metadata } from "next";
import Link from "next/link";
import { hubAccess } from "./hub-access";
import { type HubCard, hubCards } from "./hub-display";
import { Icon, type IconName } from "./line-icon";
import "./hub.css";

// The hub on the root (ticket 11): the product case in short across the full width, then cards for
// the product case page, the live demo, the clinic and the simulation, all on one desktop screen. Public; the clinic's state appears only with
// the cookie from the clinic link. It reads settings only, never Medevio, so it loads when Medevio
// does not.

export const metadata: Metadata = {
  title: "Medevio Connect · Uvolněné termíny",
};

export default async function Hub() {
  const access = await hubAccess();
  const cards = hubCards(access);
  return (
    <>
      <header className="hub-hero">
        <div className="hub-hero-inner">
          <p className="eyebrow">Medevio Connect · product case</p>
          <h1>Zrušený termín nemusí zůstat prázdný</h1>
          <p className="hub-lede">
            Když pacient zruší termín, rozšíření ho samo nabídne pacientům,
            kteří mají pozdější termín stejného typu požadavku. Kdo první
            potvrdí, toho přesune. Klinika nic neoznačuje ani nepotvrzuje.
          </p>
        </div>
      </header>
      <main className="hub">
        <nav className="hub-cards" aria-label="Rozcestník">
          {cards.map(card)}
        </nav>
      </main>
    </>
  );
}

const ICONS: Record<HubCard["key"], IconName> = {
  spec: "doc",
  demo: "play",
  clinic: "chart",
  simulation: "flask",
};

function card({ key, title, text, href, note, status }: HubCard) {
  const body = (
    <>
      <div className="hub-card-head">
        <span className="hub-card-icon">
          <Icon name={ICONS[key]} />
        </span>
        <h2>{title}</h2>
      </div>
      <p>{text}</p>
      <div className="hub-card-foot">
        {status ? (
          <span className={`hub-status status-${status.tone}`}>
            {status.label}
          </span>
        ) : null}
        {note ? (
          <span className="hub-note">
            <Icon name="lock" />
            {note}
          </span>
        ) : (
          <span className="hub-open">
            Otevřít <Icon name="arrow" />
          </span>
        )}
      </div>
    </>
  );
  if (!href) {
    return (
      <div key={key} className={`hub-card hub-card-${key} hub-card-closed`}>
        {body}
      </div>
    );
  }
  return href === "/spec" ? (
    <a key={key} className={`hub-card hub-card-${key}`} href={href}>
      {body}
    </a>
  ) : (
    <Link key={key} className={`hub-card hub-card-${key}`} href={href}>
      {body}
    </Link>
  );
}
