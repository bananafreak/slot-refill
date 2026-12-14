"use client";

import { useActionState, useState } from "react";
import { Icon } from "../line-icon";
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
  if (asking && !resetting) {
    return (
      <form action={action} className="demo-buttons">
        <span>Smazat, co se v ukázce stalo, a začít znovu?</span>
        <button type="submit" className="primary">
          Ano, resetovat
        </button>
        <button type="button" onClick={() => setAsking(false)}>
          Zpět
        </button>
      </form>
    );
  }
  return (
    <div className="demo-buttons">
      <button
        type="button"
        className="reset-button"
        disabled={pristine || waiting || resetting}
        aria-busy={resetting}
        title={pristine ? "Testovací data jsou ve výchozím stavu." : undefined}
        onClick={() => setAsking(true)}
      >
        <Icon name="reset" />
        Reset
      </button>
      {state.notice ? <output>{state.notice}</output> : null}
    </div>
  );
}
