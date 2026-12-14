import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { demoWrite, refuseDemoWrite } from "@/lib/demo/guard";
import { medevioConfigFromEnv } from "@/lib/medevio/client";
import { runConfigFromEnv } from "@/lib/run-config";
import { type HubAccess, type HubCard, hubCards } from "./hub-display";
import { Icon } from "./line-icon";
import "./hub.css";

// The hub on the root (ticket 11): the product case in short, then the product case page, the live
// demo and the clinic. Public; the clinic's state appears only with the cookie from the clinic link.
// It reads settings only, never Medevio, so the hub loads even when Medevio does not.

export const metadata: Metadata = {
  title: "Medevio Connect · Uvolněné termíny",
};

const FACTS = [
  "Nic se nepřesune bez kliknutí pacienta.",
  "Data zůstávají v Medeviu, rozšíření nemá vlastní databázi.",
  "Ukázka běží na testovací klinice s vymyšlenými pacienty.",
];

export default async function Hub() {
  const access = await hubAccess();
  const cards = hubCards(access);
  const demoOpen = access.kind === "open" && access.demo;
  return (
    <main className="hub">
      <section className="hub-hero" aria-labelledby="hub-title">
        <p className="eyebrow">Medevio Connect · product case</p>
        <h1 id="hub-title">Zrušený termín nemusí zůstat prázdný</h1>
        <p className="hub-lede">
          Když pacient zruší termín, rozšíření ho samo nabídne pacientům, kteří
          mají pozdější termín stejného typu požadavku. Kdo první potvrdí, toho
          přesune. Klinika nic neoznačuje ani nepotvrzuje.
        </p>
        <ul className="hub-facts">
          {FACTS.map((fact) => (
            <li key={fact}>
              <Icon name="check" />
              {fact}
            </li>
          ))}
        </ul>
        <div className="hub-actions">
          {/* A route handler serves the product case page, so a plain link. */}
          <a className="hub-primary" href="/spec">
            Přečíst product case
          </a>
          {demoOpen ? (
            <Link className="hub-secondary" href="/demo">
              Otevřít živou ukázku
            </Link>
          ) : null}
        </div>
      </section>

      <nav className="hub-cards" aria-label="Rozcestník">
        {cards.map(card)}
      </nav>
    </main>
  );
}

async function hubAccess(): Promise<HubAccess> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) {
    return { kind: "locked" };
  }
  return { kind: "open", clinic: clinicState(), demo: demoAvailable() };
}

function clinicState() {
  try {
    const config = runConfigFromEnv();
    return {
      stopped: config.stopped,
      eligibleTypes: config.eligibleTypeIds.length,
    };
  } catch {
    return null;
  }
}

function demoAvailable(): boolean {
  try {
    return refuseDemoWrite(demoWrite(medevioConfigFromEnv())) === null;
  } catch {
    return false;
  }
}

function card({ key, title, text, href, note, status }: HubCard) {
  const body = (
    <>
      <h2>{title}</h2>
      <p>{text}</p>
      {status ? (
        <p className={`hub-status status-${status.tone}`}>{status.label}</p>
      ) : null}
      {note ? <p className="hub-note">{note}</p> : null}
    </>
  );
  if (!href) {
    return (
      <div key={key} className="hub-card hub-card-closed">
        {body}
      </div>
    );
  }
  return href === "/spec" ? (
    <a key={key} className="hub-card" href={href}>
      {body}
    </a>
  ) : (
    <Link key={key} className="hub-card" href={href}>
      {body}
    </Link>
  );
}
