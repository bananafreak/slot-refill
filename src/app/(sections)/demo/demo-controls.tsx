"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/app/line-icon";
import copy from "@/content/copy.cs.json";
import type { DemoNotice } from "./actions";
import { useDemoLive } from "./demo-live";

// "Reset": the test clinic back to its seeded start. Off while nothing has happened since the
// last one; it deletes what the showing did, so it asks once more before it runs. While it runs,
// its arrow turns back and the panes rest; the page reads the clinic again by itself afterwards.

export function ResetDemo({
  reset,
  pristine,
}: {
  reset: (state: DemoNotice) => Promise<DemoNotice>;
  /** Nothing cancelled ahead: the clinic is as the seed left it. */
  pristine: boolean;
}) {
  const { hold, waiting } = useDemoLive();
  const [asking, setAsking] = useState(false);
  const [state, action, resetting] = useActionState(
    async (previous: DemoNotice) => {
      setAsking(false);
      hold(true);
      try {
        return await reset(previous);
      } finally {
        hold(false);
      }
    },
    { notice: null },
  );
  // The question opens under the button, over the panes: nothing in the header moves.
  return (
    <div className="demo-buttons">
      <div className="reset-wrap">
        <button
          type="button"
          className="reset-button"
          disabled={pristine || waiting || resetting}
          aria-busy={resetting}
          aria-expanded={asking && !resetting}
          title={
            pristine ? "Testovací data jsou ve výchozím stavu." : undefined
          }
          onClick={() => setAsking((open) => !open)}
        >
          <Icon name="reset" />
          Reset
        </button>
        {asking && !resetting ? (
          <form
            action={action}
            className="reset-confirm"
            onKeyDown={(event) => {
              if (event.key === "Escape") setAsking(false);
            }}
          >
            <p>{copy.demo.resetPrompt}</p>
            <div>
              <button type="submit" className="primary">
                Ano, resetovat
              </button>
              <button
                type="button"
                // biome-ignore lint/a11y/noAutofocus: the question just opened; the safe choice takes focus
                autoFocus
                onClick={() => setAsking(false)}
              >
                Zpět
              </button>
            </div>
          </form>
        ) : null}
      </div>
      {state.notice ? <output>{state.notice}</output> : null}
    </div>
  );
}
