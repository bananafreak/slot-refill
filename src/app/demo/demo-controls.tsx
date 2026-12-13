"use client";

import { useActionState, useState } from "react";
import type { DemoNotice } from "./actions";
import { useDemoLive } from "./demo-live";

// "Reset": the test clinic back to its seeded start. It deletes what the showing did, so it asks
// once more before it runs; the page reads the clinic again by itself afterwards.

export function ResetDemo({
  reset,
}: {
  reset: (state: DemoNotice) => Promise<DemoNotice>;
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
  return (
    <div className="demo-controls">
      {resetting ? (
        <output>Resetuji testovací data… trvá to asi půl minuty.</output>
      ) : asking ? (
        <form action={action} className="demo-buttons">
          <span>Smazat, co se v ukázce stalo, a začít znovu?</span>
          <button type="submit" className="primary">
            Ano, resetovat
          </button>
          <button type="button" onClick={() => setAsking(false)}>
            Zpět
          </button>
        </form>
      ) : (
        <div className="demo-buttons">
          <button
            type="button"
            disabled={waiting}
            onClick={() => setAsking(true)}
          >
            Reset
          </button>
          {state.notice ? <output>{state.notice}</output> : null}
        </div>
      )}
    </div>
  );
}
