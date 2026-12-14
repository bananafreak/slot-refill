"use client";

import { useActionState } from "react";
import type { DemoNotice } from "./actions";
import { useDemoLive } from "./demo-live";

// "Zrušit" next to a test patient's appointment: cancels it on the patient's behalf, then the page
// waits for the offers like after the main button. The server checks the patient again.

export function CancelAt({
  action,
  label,
}: {
  action: (state: DemoNotice) => Promise<DemoNotice>;
  /** Whose appointment and when, for the button's accessible name. */
  label: string;
}) {
  const { mark, wait, waiting } = useDemoLive();
  const [state, formAction, pending] = useActionState(
    async (previous: DemoNotice) => {
      const from = mark();
      const next = await action(previous);
      if (next.waiting) wait(from);
      return next;
    },
    { notice: null },
  );
  return (
    <form action={formAction} className="cancel-at">
      <button
        type="submit"
        disabled={pending || waiting}
        aria-label={`Zrušit za pacienta: ${label}`}
      >
        {pending ? "Ruším…" : "Zrušit"}
      </button>
      {state.notice && !state.waiting ? <small>{state.notice}</small> : null}
    </form>
  );
}
