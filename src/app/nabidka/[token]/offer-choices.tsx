"use client";

import { type ReactNode, useActionState, useEffect, useRef } from "react";
import { OFFER_ANSWERED } from "@/lib/demo/live";
import { Icon, type IconName } from "../../line-icon";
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
  // Shown in the live demo's right pane: tell the demo the patient answered, so it reads the
  // clinic again (ticket 10). Each answer returns a new state; the first render is no answer.
  const first = useRef(state);
  useEffect(() => {
    if (state === first.current || window.parent === window) return;
    window.parent.postMessage({ kind: OFFER_ANSWERED }, window.location.origin);
  }, [state]);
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
  const joinQueue = (
    <form action={formAction}>
      <button
        type="submit"
        name="choice"
        value="join-queue"
        className="offer-primary"
        disabled={pending}
      >
        Chci být v pořadí
      </button>
    </form>
  );
  switch (view.kind) {
    case "unknown":
      return (
        <Status icon="freed" title="Tento odkaz neplatí">
          Otevřete prosím odkaz ze zprávy od kliniky.
        </Status>
      );
    case "settled":
      return (
        <Status icon="check" title="Hotovo, termín je váš" tone="done">
          Podrobnosti najdete ve zprávách od kliniky.
        </Status>
      );
    case "gone":
      return (
        <Status icon="freed" title="Nabídka už neplatí">
          Váš termín se mezitím změnil. Podrobnosti najdete ve zprávách od
          kliniky.
        </Status>
      );
    case "expired":
      return (
        <>
          <Status icon="clock" title="Nabídka vypršela" />
          <Current current={view.current} />
          {view.queued ? <Queued /> : view.current ? joinQueue : null}
        </>
      );
    case "declined":
      return (
        <>
          <Status icon="check" title="Rozumíme">
            Tento termín vám nedržíme. Další nabídky vám rádi pošleme.
          </Status>
          <Current current={view.current} />
        </>
      );
    case "opted-out":
      return (
        <>
          <Status icon="check" title="Další nabídky vám neposíláme" />
          <Current current={view.current} />
        </>
      );
    case "open": {
      const free = view.slots.filter((slot) => !slot.taken);
      const taken = view.slots.filter((slot) => slot.taken);
      return (
        <>
          <p className="offer-eyebrow">Zpráva od vaší kliniky</p>
          <h1>
            {free.length ? "Můžete přijít dřív" : "Dřívější termín je pryč"}
          </h1>
          <Current current={view.current} pick={free.length > 0} />
          {view.queued ? <Queued /> : null}

          {free.length ? (
            <section aria-labelledby="free-heading">
              <h2 id="free-heading" className="offer-label">
                {free.length === 1 ? "Volný termín" : "Volné termíny"}
              </h2>
              <ul className="offer-slots">
                {free.map((slot) => (
                  <li key={slot.value}>
                    <span className="offer-slot-time">{slot.label}</span>
                    <form action={formAction}>
                      <input type="hidden" name="slot" value={slot.value} />
                      <button
                        type="submit"
                        name="choice"
                        value="accept"
                        className="offer-primary"
                        disabled={pending}
                        aria-label={`Beru termín ${slot.label}`}
                      >
                        Beru
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
              <p className="offer-hint">
                Termín dostane ten, kdo potvrdí první.
              </p>
            </section>
          ) : (
            <>
              <p>Teď pro vás žádný volný termín nemáme.</p>
              {view.joinQueue ? joinQueue : null}
            </>
          )}

          {taken.length ? (
            <p className="offer-taken">
              Už obsazeno: {taken.map((slot) => slot.label).join(", ")}
            </p>
          ) : null}

          <form action={formAction} className="offer-quiet">
            <button
              type="submit"
              name="choice"
              value="decline"
              disabled={pending}
            >
              Nechci, nechám si svůj termín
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

/** A state the offer ended in: an icon, a heading, a line of what it means. */
function Status({
  icon,
  title,
  tone,
  children,
}: {
  icon: IconName;
  title: string;
  tone?: "done";
  children?: ReactNode;
}) {
  return (
    <div className={tone ? `offer-status ${tone}` : "offer-status"}>
      <span className="offer-status-icon">
        <Icon name={icon} />
      </span>
      <h1>{title}</h1>
      {children ? <p>{children}</p> : null}
    </div>
  );
}

function Queued() {
  return (
    <p className="offer-queued">
      <Icon name="user" />
      Jste v pořadí na další uvolněný termín.
    </p>
  );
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
    <div className="offer-current">
      <span className="offer-label">Váš termín teď</span>
      <strong>{current}</strong>
      <span>
        {pick ? "Zůstává vám, pokud si nevyberete jiný." : "Zůstává vám."}
      </span>
    </div>
  );
}
