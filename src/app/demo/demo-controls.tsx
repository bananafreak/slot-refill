"use client";

import { useRouter } from "next/navigation";
import { useActionState, useTransition } from "react";
import type { CheckState } from "../actions";
import type { DemoNotice } from "./actions";

// The demo's buttons: start a cycle, run the sweep, read the clinic again. Each says what it did.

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
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [cancelled, cancelAction, cancelling] = useActionState(cancel, {
    notice: null,
  });
  const [prepared, prepareAction, preparing] = useActionState(prepare, {
    notice: null,
  });
  const [checked, checkAction, checking] = useActionState(check, {
    notice: null,
  });
  const busy = cancelling || preparing || checking || refreshing;
  return (
    <div className="demo-controls">
      <div className="demo-buttons">
        {canCancel ? (
          <form action={cancelAction}>
            <button type="submit" className="primary" disabled={busy}>
              {cancelling ? "Ruším…" : "Pacient zruší termín"}
            </button>
          </form>
        ) : (
          <form action={prepareAction}>
            <button type="submit" className="primary" disabled={busy}>
              {preparing ? "Připravuji…" : "Připravit další kolo"}
            </button>
          </form>
        )}
        <form action={checkAction}>
          <button type="submit" disabled={busy}>
            {checking ? "Kontroluji…" : "Zkontrolovat teď"}
          </button>
        </form>
        <button
          type="button"
          disabled={busy}
          onClick={() => startRefresh(() => router.refresh())}
        >
          {refreshing ? "Načítám…" : "Obnovit"}
        </button>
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
