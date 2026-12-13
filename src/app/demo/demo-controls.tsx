"use client";

import { useActionState } from "react";
import type { CheckState } from "../actions";
import type { DemoNotice } from "./actions";
import { useDemoLive } from "./demo-live";

// The demo's buttons: start a cycle, cancel, run the sweep. Each says what it did; the page reads
// the clinic again by itself (DemoLive), and after a cancel waits for the offers.

type Action<S> = (state: S) => Promise<S>;

export function DemoControls({
  canCancel,
  cancel,
  prepare,
  check,
}: {
  canCancel: boolean;
  cancel: Action<DemoNotice>;
  prepare: Action<DemoNotice>;
  check: Action<CheckState>;
}) {
  const { mark, wait, waiting } = useDemoLive();
  const [cancelled, cancelAction, cancelling] = useActionState(
    async (previous: DemoNotice) => {
      const from = mark();
      const next = await cancel(previous);
      if (next.waiting) wait(from);
      return next;
    },
    { notice: null },
  );
  const [prepared, prepareAction, preparing] = useActionState(prepare, {
    notice: null,
  });
  const [checked, checkAction, checking] = useActionState(check, {
    notice: null,
  });
  // While offers are awaited, the sweep stays at hand: it is what to try when the webhook is late.
  const busy = cancelling || preparing || checking;
  return (
    <div className="demo-controls">
      <div className="demo-buttons">
        {canCancel ? (
          <form action={cancelAction}>
            <button
              type="submit"
              className="primary"
              disabled={busy || waiting}
            >
              {cancelling ? "Ruším…" : "Pacient zruší termín"}
            </button>
          </form>
        ) : (
          <form action={prepareAction}>
            <button
              type="submit"
              className="primary"
              disabled={busy || waiting}
            >
              {preparing ? "Připravuji…" : "Připravit další kolo"}
            </button>
          </form>
        )}
        <form action={checkAction}>
          <button type="submit" disabled={busy}>
            {checking ? "Kontroluji…" : "Zkontrolovat teď"}
          </button>
        </form>
      </div>
      {[cancelled, prepared, checked].map((state, index) =>
        state.notice ? (
          // A fixed list of three notices.
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
          <output key={index}>{state.notice}</output>
        ) : null,
      )}
    </div>
  );
}
