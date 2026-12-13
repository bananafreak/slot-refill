"use client";

import { useActionState } from "react";
import type { ChoiceState } from "./actions";

// The offer page as the patient sees it: only times, never a name or a request's content, since a
// forwarded link must reveal nothing (spec: Patient links). The server formats every time.

export type OfferDisplay =
  | { kind: "unknown" | "settled" | "gone" }
  | { kind: "declined" | "opted-out"; current: string | null }
  | { kind: "expired"; current: string | null; queued: boolean }
  | {
      kind: "open";
      current: string | null;
      queued: boolean;
      /** Nothing free is left: "Chci být v pořadí" keeps the patient's chance. */
      joinQueue: boolean;
      /** `value` is the slot's start, sent back with Beru; the server checks it again. */
      slots: { value: string; label: string; taken: boolean }[];
    };

type Action = (state: ChoiceState, form: FormData) => Promise<ChoiceState>;

export function OfferChoices({
  action,
  view,
}: {
  action: Action;
  view: OfferDisplay;
}) {
  const [state, formAction, pending] = useActionState(action, {
    notice: null,
  });
  return (
    <>
      {state.notice ? (
        <output className="offer-notice">{state.notice}</output>
      ) : null}
      <Body view={view} formAction={formAction} pending={pending} />
    </>
  );
}

function Body({
  view,
  formAction,
  pending,
}: {
  view: OfferDisplay;
  formAction: (form: FormData) => void;
  pending: boolean;
}) {
  switch (view.kind) {
    case "unknown":
      return (
        <>
          <h1>Tento odkaz neplatí.</h1>
          <p>Otevřete prosím odkaz ze zprávy od kliniky.</p>
        </>
      );
    case "settled":
      return <h1>Hotovo</h1>;
    case "gone":
      return (
        <>
          <h1>Nabídka už neplatí</h1>
          <p>
            Váš termín se mezitím změnil. Podrobnosti najdete ve zprávách od
            kliniky.
          </p>
        </>
      );
    case "expired":
      return (
        <>
          <h1>Nabídka vypršela</h1>
          <Current current={view.current} />
          {view.queued ? (
            <p className="offer-queued">
              Jste v pořadí na další uvolněný termín.
            </p>
          ) : view.current ? (
            <form action={formAction} className="offer-other">
              <button
                type="submit"
                name="choice"
                value="join-queue"
                disabled={pending}
              >
                Chci být v pořadí
              </button>
            </form>
          ) : null}
        </>
      );
    case "declined":
      return (
        <>
          <h1>Rozumíme</h1>
          <p>Tento termín vám nedržíme. Další nabídky vám rádi pošleme.</p>
          <Current current={view.current} />
        </>
      );
    case "opted-out":
      return (
        <>
          <h1>Další nabídky vám neposíláme</h1>
          <Current current={view.current} />
        </>
      );
    case "open": {
      const free = view.slots.some((slot) => !slot.taken);
      return (
        <>
          <h1>Uvolnil se dřívější termín</h1>
          <Current current={view.current} pick />
          {view.queued ? (
            <p className="offer-queued">
              Jste v pořadí na další uvolněný termín.
            </p>
          ) : null}
          {free ? null : <p>Teď pro vás žádný volný termín nemáme.</p>}
          {view.joinQueue ? (
            <form action={formAction} className="offer-other">
              <button
                type="submit"
                name="choice"
                value="join-queue"
                disabled={pending}
              >
                Chci být v pořadí
              </button>
            </form>
          ) : null}
          <ul className="offer-slots">
            {view.slots.map((slot) => (
              <li key={slot.value}>
                <span>{slot.label}</span>
                {slot.taken ? (
                  <span className="offer-taken">Obsazeno</span>
                ) : (
                  <form action={formAction}>
                    <input type="hidden" name="slot" value={slot.value} />
                    <button
                      type="submit"
                      name="choice"
                      value="accept"
                      disabled={pending}
                    >
                      Beru
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {free ? (
            <p className="offer-rule">Termín dostane ten, kdo potvrdí první.</p>
          ) : null}
          <form action={formAction} className="offer-other">
            <button
              type="submit"
              name="choice"
              value="decline"
              disabled={pending}
            >
              Nechci
            </button>
            <button
              type="submit"
              name="choice"
              value="opt-out"
              disabled={pending}
            >
              Neposílat další nabídky
            </button>
          </form>
        </>
      );
    }
  }
}

function Current({
  current,
  pick,
}: {
  current: string | null;
  pick?: boolean;
}) {
  if (!current) return null;
  return (
    <p className="offer-current">
      Váš současný termín: <strong>{current}</strong>.{" "}
      {pick ? "Zůstává vám, pokud si nevyberete jiný." : "Zůstává vám."}
    </p>
  );
}
