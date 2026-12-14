"use client";

import { useActionState } from "react";
import type { CheckState } from "./actions";

// The "Zkontrolovat teď" button and what the run did.

type Action = (state: CheckState) => Promise<CheckState>;

export function CheckNow({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {
    notice: null,
  });
  return (
    <form action={formAction} className="check-now">
      <button type="submit" disabled={pending}>
        {pending ? "Kontroluji…" : "Zkontrolovat teď"}
      </button>
      {state.notice ? <output>{state.notice}</output> : null}
    </form>
  );
}
