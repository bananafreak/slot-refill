import Link from "next/link";
import type { ReactNode } from "react";
import copy from "@/content/copy.cs.json";
import { hubAccess } from "../hub-access";
import { type HubCard, hubCards } from "../hub-display";
import { Icon, type IconName } from "../line-icon";
import "./prototypes.css";

type Variant = "editorial" | "system" | "minimal";

const labels = copy.hubPrototypes;
const icons: Record<HubCard["key"], IconName> = {
  spec: "doc",
  demo: "play",
  clinic: "chart",
  simulation: "flask",
};
const numbers = { spec: "01", demo: "02", clinic: "03", simulation: "04" };

export async function HubPrototype({ variant }: { variant: Variant }) {
  const cards = hubCards(await hubAccess());
  return (
    <main className={`prototype prototype-${variant}`}>
      <header className="proto-top">
        <Link href="/" className="proto-brand">
          <span className="proto-mark"><Icon name="move" /></span>
          {labels.name}
          <small>Medevio Connect</small>
        </Link>
        <nav className="proto-switch" aria-label={labels.switchLabel}>
          <Link href="/">{labels.original}</Link>
          {(["editorial", "system", "minimal"] as const).map((item) => (
            <Link
              key={item}
              href={`/prototypy/${item}`}
              aria-current={variant === item ? "page" : undefined}
            >
              {labels.variants[item]}
            </Link>
          ))}
        </nav>
      </header>
      {variant === "editorial" ? (
        <Editorial cards={cards} />
      ) : variant === "system" ? (
        <SystemMap cards={cards} />
      ) : (
        <Minimal cards={cards} />
      )}
    </main>
  );
}

function Destination({
  card,
  className,
  children,
}: {
  card: HubCard;
  className: string;
  children: ReactNode;
}) {
  const styles = `${className}${card.href ? "" : " proto-locked"}`;
  if (!card.href) {
    return <div className={styles}>{children}</div>;
  }
  if (card.href === "/spec") {
    return <a className={styles} href={card.href}>{children}</a>;
  }
  return <Link className={styles} href={card.href}>{children}</Link>;
}

function Action({ card }: { card: HubCard }) {
  return (
    <span className="proto-action">
      {card.note ? <><Icon name="lock" />{card.note}</> : <Icon name="arrow" />}
    </span>
  );
}

function Editorial({ cards }: { cards: ReturnType<typeof hubCards> }) {
  const [spec, ...rest] = cards;
  const e = labels.editorial;
  return (
    <>
      <div className="editorial-cover">
        <div className="editorial-copy">
          <p className="proto-kicker">{e.chapter}</p>
          <h1>{copy.site.heroTitle}</h1>
          <p className="proto-lede">{copy.site.heroLead}</p>
          <Destination card={spec} className="editorial-cta">
            {e.cta}<Icon name="arrow" />
          </Destination>
        </div>
        <figure className="editorial-figure">
          <figcaption>{e.visualLabel}</figcaption>
          <div className="editorial-calendar">
            <span />
            <span className="calendar-label">{e.earlier}</span>
            <span className="calendar-label">{e.later}</span>
            <span className="calendar-phase">{e.before}</span>
            <span className="calendar-slot slot-empty">{e.free}</span>
            <span className="calendar-slot slot-booked">{e.booked}</span>
            <span />
            <span className="calendar-shift"><Icon name="arrow" /></span>
            <span />
            <span className="calendar-phase">{e.after}</span>
            <span className="calendar-slot slot-booked">{e.booked}<Icon name="check" /></span>
            <span className="calendar-slot slot-empty">{e.free}</span>
          </div>
          <p>{e.caption}</p>
        </figure>
      </div>
      <section className="editorial-evidence" aria-label={e.evidence}>
        <p className="proto-kicker">{e.evidence}</p>
        <div className="editorial-links">
          {rest.map((card) => (
            <Destination key={card.key} card={card} className="editorial-link">
              <span className="proto-number">{numbers[card.key]}</span>
              <Icon name={icons[card.key]} />
              <h2>{card.title}</h2>
              <p>{card.text}</p>
              <Action card={card} />
            </Destination>
          ))}
        </div>
      </section>
    </>
  );
}

function SystemMap({ cards }: { cards: ReturnType<typeof hubCards> }) {
  const s = labels.system;
  return (
    <>
      <div className="system-intro">
        <p className="proto-kicker">{s.label}</p>
        <h1>{copy.site.heroTitle}</h1>
        <p className="proto-lede">{copy.site.heroLead}</p>
      </div>
      <nav className="system-map" aria-label={s.label}>
        <div className="system-core">
          <span className="core-icon"><Icon name="freed" /></span>
          <h2>{s.center}</h2>
          <ol className="core-flow">
            {s.flow.map((step, index) => (
              <li key={step}><span>{index + 1}</span>{step}</li>
            ))}
          </ol>
          <p>{s.caption}</p>
        </div>
        {cards.map((card) => (
          <Destination key={card.key} card={card} className={`system-node node-${card.key}`}>
            <span className="node-role">{s.roles[card.key]}</span>
            <span className="node-icon"><Icon name={icons[card.key]} /></span>
            <h2>{card.title}</h2>
            <p>{card.text}</p>
            <Action card={card} />
          </Destination>
        ))}
      </nav>
    </>
  );
}

function Minimal({ cards }: { cards: ReturnType<typeof hubCards> }) {
  const m = labels.minimal;
  return (
    <div className="minimal-layout">
      <div className="minimal-copy">
        <p className="proto-kicker">{m.label}</p>
        <h1>{copy.site.heroTitle}</h1>
        <p className="proto-lede">{copy.site.heroLead}</p>
        <span className="minimal-foot">{m.footer}</span>
      </div>
      <nav className="minimal-index" aria-label={m.index}>
        <p className="proto-kicker">{m.index} <span>01 — 04</span></p>
        {cards.map((card) => (
          <Destination key={card.key} card={card} className="minimal-row">
            <span className="proto-number">{numbers[card.key]}</span>
            <div>
              <h2>{card.title}</h2>
              <p>{card.text}</p>
            </div>
            <Action card={card} />
          </Destination>
        ))}
      </nav>
    </div>
  );
}
