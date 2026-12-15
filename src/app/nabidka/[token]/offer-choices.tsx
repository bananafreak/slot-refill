"use client";

import { type ReactNode, useActionState, useEffect, useRef } from "react";
import copy from "@/content/copy.cs.json";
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
        {copy.offer.joinQueue}
      </button>
    </form>
  );
  switch (view.kind) {
    case "unknown":
      return (
        <Status icon="freed" title={copy.offer.unknownTitle}>
          {copy.offer.unknownText}
        </Status>
      );
    case "settled":
      return (
        <Status icon="check" title={copy.offer.doneTitle} tone="done">
          {copy.offer.doneText}
        </Status>
      );
    case "gone":
      return (
        <Status icon="freed" title={copy.offer.goneTitle}>
          {copy.offer.goneText}
        </Status>
      );
    case "expired":
      return (
        <>
          <Status icon="clock" title={copy.offer.expiredTitle} />
          <Current current={view.current} />
          {view.queued ? <Queued /> : view.current ? joinQueue : null}
        </>
      );
    case "declined":
      return (
        <>
          <Status icon="check" title={copy.offer.declinedTitle}>
            {copy.offer.declinedText}
          </Status>
          <Current current={view.current} />
        </>
      );
    case "opted-out":
      return (
        <>
          <Status icon="check" title={copy.offer.optedOutTitle} />
          <Current current={view.current} />
        </>
      );
    case "open": {
      const free = view.slots.filter((slot) => !slot.taken);
      const taken = view.slots.filter((slot) => slot.taken);
      return (
        <>
          <p className="offer-eyebrow">{copy.offer.eyebrow}</p>
          <h1>{free.length ? copy.offer.openTitle : copy.offer.takenTitle}</h1>
          {/* The offer first and strongest; the patient's own time under it, the fallback. */}
          {free.length ? null : <Current current={view.current} pick={false} />}
          {view.queued ? <Queued /> : null}

          {free.length ? (
            <section aria-labelledby="free-heading">
              <h2 id="free-heading" className="offer-label">
                {free.length === 1 ? copy.offer.freeOne : copy.offer.freeMany}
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
                        aria-label={`${copy.offer.acceptLabel} ${slot.label}`}
                      >
                        {copy.offer.accept}
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
              <p className="offer-hint">{copy.offer.firstWins}</p>
              <Current current={view.current} pick />
            </section>
          ) : (
            <>
              <p>{copy.offer.noFree}</p>
              {view.joinQueue ? joinQueue : null}
            </>
          )}

          {taken.length ? (
            <p className="offer-taken">
              {copy.offer.taken} {taken.map((slot) => slot.label).join(", ")}
            </p>
          ) : null}

          <form action={formAction} className="offer-quiet">
            <button
              type="submit"
              name="choice"
              value="decline"
              disabled={pending}
            >
              {copy.offer.decline}
            </button>
            <button
              type="submit"
              name="choice"
              value="opt-out"
              disabled={pending}
            >
              {copy.offer.optOut}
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
      {copy.offer.queued}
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
      <span className="offer-label">{copy.offer.currentLabel}</span>
      <strong>{current}</strong>
      <span>{pick ? copy.offer.keepIfNoChoice : copy.offer.kept}</span>
    </div>
  );
}
