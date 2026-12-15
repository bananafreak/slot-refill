import type { Metadata } from "next";
import Link from "next/link";
import copy from "@/content/copy.cs.json";
import { hubAccess } from "./hub-access";
import { type HubCard, hubCards } from "./hub-display";
import { Icon, type IconName } from "./line-icon";
import "./hub.css";

export const metadata: Metadata = {
  title: copy.site.title,
};

const ICONS: Record<HubCard["key"], IconName> = {
  spec: "doc",
  demo: "play",
  clinic: "chart",
  simulation: "flask",
};

export default async function Hub() {
  const cards = hubCards(await hubAccess());

  return (
    <main className="hub">
      <header className="hub-header">
        <Link href="/" className="hub-brand">
          <span className="hub-mark">
            <Icon name="move" />
          </span>
          {copy.hub.name}
        </Link>
      </header>
      <div className="hub-layout">
        <div className="hub-copy">
          <p className="hub-kicker">{copy.hub.eyebrow}</p>
          <h1>{copy.site.heroTitle}</h1>
          <p className="hub-lede">{copy.site.heroLead}</p>
          <p className="hub-byline">
            {copy.hub.byline}{" "}
            <a
              href={copy.hub.authorUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy.hub.author}
            </a>
          </p>
        </div>
        <nav className="hub-index" aria-label={copy.hub.index}>
          <p className="hub-kicker">{copy.hub.index}</p>
          {cards.map((card) => (
            <Destination key={card.key} card={card} />
          ))}
        </nav>
      </div>
    </main>
  );
}

function Destination({ card }: { card: HubCard }) {
  const className = `hub-row hub-row-${card.key}${card.href ? "" : " hub-row-locked"}`;
  const content = (
    <>
      <span className="hub-row-icon">
        <Icon name={ICONS[card.key]} />
      </span>
      <div>
        <h2>{card.title}</h2>
        <p>{card.text}</p>
      </div>
      <span className="hub-action">
        {card.note ? (
          <>
            <Icon name="lock" />
            {card.note}
          </>
        ) : (
          <Icon name="arrow" />
        )}
      </span>
    </>
  );

  if (!card.href) {
    return <div className={className}>{content}</div>;
  }
  if (card.href === "/spec") {
    return (
      <a className={className} href={card.href}>
        {content}
      </a>
    );
  }
  return (
    <Link className={className} href={card.href}>
      {content}
    </Link>
  );
}
