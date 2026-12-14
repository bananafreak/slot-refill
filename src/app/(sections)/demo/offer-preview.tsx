"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/app/line-icon";
import type { OfferState } from "@/lib/demo/demo";
import { pagesToReload } from "@/lib/demo/live";

// The offered patients on one screen: every name with where their offer stands, the ones still to
// answer first; one patient's page open beside them, as the patient sees it. All pages load at
// once in the background, so switching is instant; after an answer the pages it may change reload.

export type OfferChoice = {
  patient: string;
  path: string;
  sent: string;
  state: OfferState;
  /** Why this patient got it: the request type and their appointment, for the clinic's eyes. */
  type: string;
  appointment: string;
};

const STATE: Record<OfferState, { label: string; icon: IconName }> = {
  waiting: { label: "čeká na odpověď", icon: "clock" },
  moved: { label: "Beru · přesunut", icon: "move" },
  changed: { label: "termín se změnil", icon: "freed" },
  queued: { label: "v pořadí", icon: "user" },
  declined: { label: "Nechci", icon: "check" },
  "opted-out": { label: "Neposílat", icon: "check" },
};

export function OfferPreview({ offers }: { offers: OfferChoice[] }) {
  const [openPath, setOpenPath] = useState<string | null>(null);
  const shown = offers.find((o) => o.path === openPath) ?? offers[0];
  const frames = useRef(new Map<string, HTMLIFrameElement>());

  // A patient answered: reload, in the background, the pages that may show something new.
  const before = useRef(offers);
  useEffect(() => {
    for (const path of pagesToReload(before.current, offers)) {
      frames.current.get(path)?.contentWindow?.location.reload();
    }
    before.current = offers;
  }, [offers]);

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
      <p className="offer-why">
        <strong>{shown.patient}</strong>
        <span>
          {[shown.type, shown.appointment].filter(Boolean).join(" · ")}
        </span>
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
            src={offer.path}
            hidden={offer !== shown}
            title={`Nabídka pro ${offer.patient}`}
          />
        ))}
      </div>
    </div>
  );
}
