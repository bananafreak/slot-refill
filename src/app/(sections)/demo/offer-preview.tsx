"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/app/line-icon";
import type { OfferState } from "@/lib/demo/demo";
import { framesToLoad, pagesToReload } from "@/lib/demo/live";

// The offered patients on one screen: every name with where their offer stands, the ones still to
// answer first; one patient's page open beside them, as the patient sees it. The shown page loads
// first, the rest one at a time in the background, so switching is instant and a move elsewhere
// does not wait for six pages at once; after an answer the pages it may change reload.

export type OfferChoice = {
  patient: string;
  path: string;
  sent: string;
  state: OfferState;
  /** Why this patient got it: the request type and their appointment, for the clinic's eyes. */
  type: string;
  /** The request type's colour, as in the calendar. */
  tone: CSSProperties;
  appointment: string;
};

const STATE: Record<OfferState, { label: string; icon: IconName }> = {
  waiting: { label: "čeká na odpověď", icon: "clock" },
  moved: { label: "přesunut", icon: "move" },
  changed: { label: "termín se změnil", icon: "freed" },
  queued: { label: "v pořadí", icon: "user" },
  declined: { label: "odmítnuto", icon: "check" },
  "opted-out": { label: "Neposílat", icon: "check" },
};

export function OfferPreview({ offers }: { offers: OfferChoice[] }) {
  const [openPath, setOpenPath] = useState<string | null>(null);
  const shown = offers.find((o) => o.path === openPath) ?? offers[0];
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const [started, setStarted] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  const order = [
    ...offers.filter((o) => o.state === "waiting"),
    ...offers.filter((o) => o.state !== "waiting"),
  ].map((o) => o.path);
  const active = shown
    ? framesToLoad(order, shown.path, started, loaded)
    : started;
  // A page once started keeps its address, so it is never loaded twice.
  useEffect(() => {
    if (active.size !== started.size) setStarted(active);
  }, [active, started]);

  // A patient answered: reload, in the background, the pages that may show something new.
  const before = useRef(offers);
  // A page that only finished loading reloads nothing: the offers did not change since.
  useEffect(() => {
    for (const path of pagesToReload(before.current, offers, loaded)) {
      frames.current.get(path)?.contentWindow?.location.reload();
    }
    before.current = offers;
  }, [offers, loaded]);

  if (!shown) {
    return <p className="pane-empty">Zatím žádná nabídka s platným odkazem.</p>;
  }
  const waiting = offers.filter((o) => o.state === "waiting");
  const decided = offers.filter((o) => o.state !== "waiting");
  const group = (title: string, list: OfferChoice[], quiet: boolean) =>
    list.length ? (
      <div className={quiet ? "offer-group quiet" : "offer-group"}>
        <h3>{title}</h3>
        <ul className="offer-picker">
          {list.map((offer) => (
            <li key={offer.path}>
              <button
                type="button"
                className={`state-${offer.state}`}
                aria-pressed={offer === shown}
                onClick={() => setOpenPath(offer.path)}
              >
                <span>{offer.patient}</span>
                <small>
                  <Icon name={STATE[offer.state].icon} />
                  {STATE[offer.state].label} · {offer.sent}
                </small>
              </button>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <div className="offer-preview">
      {group("Čekají na odpověď", waiting, false)}
      {group("Rozhodli", decided, true)}
      <div className="offer-shown">
        <p className="offer-why">
          <strong>{shown.patient}</strong>
          {shown.type ? (
            <span className="type-tag" style={shown.tone}>
              {shown.type}
            </span>
          ) : null}
          <span>{shown.appointment}</span>
        </p>
        {/* Every patient's page loads at once, hidden but the one shown, so a switch is instant. */}
        <div className="offer-frames">
          {offers.map((offer) => (
            <iframe
              key={offer.path}
              ref={(frame) => {
                if (frame) frames.current.set(offer.path, frame);
                else frames.current.delete(offer.path);
              }}
              src={active.has(offer.path) ? offer.path : undefined}
              onLoad={(event) => {
                // An iframe without an address loads a blank page too: count only real ones.
                if (!event.currentTarget.getAttribute("src")) return;
                fitToPage(event.currentTarget);
                setLoaded((before) =>
                  before.has(offer.path)
                    ? before
                    : new Set(before).add(offer.path),
                );
              }}
              hidden={offer !== shown}
              title={`Nabídka pro ${offer.patient}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** The frame as tall as the patient's page, now and after each answer: no empty box below it. */
function fitToPage(frame: HTMLIFrameElement) {
  // The body, not the root: the root is never shorter than the frame, so the frame could not shrink.
  const page = frame.contentDocument?.body;
  if (!page) return;
  const fit = () => {
    const height = Math.ceil(page.getBoundingClientRect().height);
    // A hidden frame measures nothing: keep its last height until it shows again.
    if (height > 0) frame.style.height = `${height}px`;
  };
  fit();
  new ResizeObserver(fit).observe(page);
}
