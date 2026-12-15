"use client";

import { useState } from "react";
import type { RowDisplay } from "@/app/overview-display";
import copy from "@/content/copy.cs.json";
import { filterByPatient } from "@/lib/overview/patient-filter";

// One row per freed slot, its steps on expand, and the front desk's patient search: only the
// slots that involve the patient, open, with their steps marked. Filters the rows already sent.

export function SlotTable({ rows }: { rows: RowDisplay[] }) {
  const [query, setQuery] = useState("");
  const searching = query.trim() !== "";
  const found = filterByPatient(rows, query);
  return (
    <section aria-labelledby="slots-heading">
      <div className="slots-head">
        <h2 id="slots-heading">Uvolněné termíny</h2>
        <label className="patient-search">
          <span>Hledat pacienta</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="jméno nebo příjmení"
            autoComplete="off"
          />
        </label>
      </div>
      {found.length === 0 ? (
        <p className="slots-empty">
          {searching ? copy.clinic.noPatient : copy.clinic.noSlots}
        </p>
      ) : (
        <ul className="slots">
          <li className="slots-columns" aria-hidden="true">
            <span>Termín</span>
            <span>Uvolnění</span>
            <span>Nabídnuto</span>
            <span>Výsledek</span>
            <span>Pozdě</span>
          </li>
          {found.map(({ row, marked }) => (
            <li key={`${row.key}-${searching}`} data-state={row.state}>
              <details open={searching}>
                <summary>
                  <span>
                    <strong>{row.slot}</strong>
                    {row.calendar ? <small>{row.calendar}</small> : null}
                  </span>
                  <span>{row.freedBy}</span>
                  <span>{row.offered}</span>
                  <span className="slot-result">{row.result}</span>
                  {/* Zero late reads as noise in every row: a late accept stands out alone. */}
                  <span>{row.late || ""}</span>
                </summary>
                <ol className="steps">
                  {row.steps.map((step, index) => (
                    <li
                      // Steps of one row keep their order; the index is their identity.
                      // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
                      key={index}
                      className={marked[index] ? "step-marked" : undefined}
                    >
                      <time>{step.time}</time>
                      <span>{step.patient ?? ""}</span>
                      <span>{step.what}</span>
                    </li>
                  ))}
                </ol>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
