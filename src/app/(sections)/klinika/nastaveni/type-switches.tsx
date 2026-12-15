"use client";

import { type FormEvent, startTransition, useActionState } from "react";
import type { SettingsRow } from "@/lib/clinic-settings";
import type { SaveState } from "./actions";

// The switches of the settings tab (ticket 13), saved together with one button. The form is sent
// by hand: a form action would reset the switches to their old state while the page reloads.

export function TypeSwitches({
  rows,
  showCalendars,
  changed,
  save,
}: {
  rows: SettingsRow[];
  /** A clinic with one calendar gets no calendars column. */
  showCalendars: boolean;
  /** The line under the list: when the clinic last changed its choice. */
  changed: string;
  save: (state: SaveState, form: FormData) => Promise<SaveState>;
}) {
  const [state, action, saving] = useActionState(save, { notice: null });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
  return (
    <form onSubmit={submit} className="settings-form">
      <table className="settings-types">
        <thead>
          <tr>
            <th scope="col">Typ požadavku</th>
            <th scope="col">Nabízet dřív</th>
            {showCalendars ? <th scope="col">Kalendáře</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <label htmlFor={`type-${row.id}`}>{row.name}</label>
              </td>
              <td>
                <input
                  type="checkbox"
                  className="switch"
                  id={`type-${row.id}`}
                  name="type"
                  value={row.id}
                  defaultChecked={row.eligible}
                />
              </td>
              {showCalendars ? (
                <td className="calendars">{row.calendars.join(", ")}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="settings-save">
        <button type="submit" disabled={saving} aria-busy={saving}>
          {saving ? "Ukládám…" : "Uložit"}
        </button>
        <output>{state.notice}</output>
      </div>
      <p className="settings-note">{changed}</p>
    </form>
  );
}
