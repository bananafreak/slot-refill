"use client";

import { useState } from "react";

// The offered patients on one screen: every name at once, one patient's page open beside them,
// as the patient sees it. Picking another name opens theirs.

export type OfferChoice = { patient: string; path: string; sent: string };

export function OfferPreview({ offers }: { offers: OfferChoice[] }) {
  const [open, setOpen] = useState(0);
  const shown = offers[open] ?? offers[0];
  if (!shown) {
    return <p className="pane-empty">Zatím žádná nabídka s platným odkazem.</p>;
  }
  return (
    <div className="offer-preview">
      <ul className="offer-picker" aria-label="Pacienti s nabídkou">
        {offers.map((offer, index) => (
          <li key={offer.path}>
            <button
              type="button"
              aria-pressed={offer === shown}
              onClick={() => setOpen(index)}
            >
              <span>{offer.patient}</span>
              <small>{offer.sent}</small>
            </button>
          </li>
        ))}
      </ul>
      <iframe
        key={shown.path}
        src={shown.path}
        title={`Nabídka pro ${shown.patient}`}
      />
    </div>
  );
}
