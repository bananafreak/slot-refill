"use client";

import { useEffect, useRef, useState } from "react";
import type { OfferState } from "@/lib/demo/demo";
import { useDemoLive } from "./demo-live";
import { Icon, type IconName } from "./line-icon";
import { keepOpened } from "./opened-pages";

// The offered patients on one screen: every name with where their offer stands, the ones still to
// answer first; one patient's page open beside them, as the patient sees it. A page once opened
// stays loaded, so going back is instant; it reloads in the background when the demo changes.

export type OfferChoice = {
  patient: string;
  path: string;
  sent: string;
  state: OfferState;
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
  const { pages: version } = useDemoLive();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const shown = offers.find((o) => o.path === openPath) ?? offers[0];
  const [loaded, setLoaded] = useState<string[]>([]);
  const frames = useRef(new Map<string, HTMLIFrameElement>());

  // Keep every page once opened.
  useEffect(() => {
    if (shown && !loaded.includes(shown.path)) {
      setLoaded((paths) => keepOpened(paths, shown.path));
    }
  }, [shown, loaded]);

  // The demo changed: the pages already open may show something new.
  const lastVersion = useRef(version);
  useEffect(() => {
    if (lastVersion.current === version) return;
    lastVersion.current = version;
    for (const frame of frames.current.values()) {
      frame.contentWindow?.location.reload();
    }
  }, [version]);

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

  const pages = keepOpened(loaded, shown.path);
  return (
    <div className="offer-preview">
      {group("Čekají na odpověď", waiting, false)}
      {group("Rozhodli", decided, true)}
      <div className="offer-frames">
        {pages
          .filter((path) => offers.some((o) => o.path === path))
          .map((path) => (
            <iframe
              key={path}
              ref={(frame) => {
                if (frame) frames.current.set(path, frame);
                else frames.current.delete(path);
              }}
              src={path}
              hidden={path !== shown.path}
              title={`Nabídka pro ${offers.find((o) => o.path === path)?.patient ?? ""}`}
            />
          ))}
      </div>
    </div>
  );
}
