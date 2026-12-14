"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { nextRead, OFFER_ANSWERED } from "@/lib/demo/live";

// Keeps the demo live (ticket 10) without reading on a timer: after a cancel it reads until the
// offers come and shows the wave meanwhile; after a patient answers on a page in the right pane
// (the page tells it, see OFFER_ANSWERED) it reads at once, then follows a while for the wave the
// move may send. When to read is decided by nextRead (lib/demo/live.ts).

/** The webhook usually lands within this; then the run sends the offers. */
const WEBHOOK_MS = 3_000;

type Waiting = { from: string; since: number };

const Live = createContext<{
  /** Stops reading the clinic while a reset empties it, and starts again after. */
  hold: (on: boolean) => void;
  /** The newest offer now; take it before a cancel, then pass it to `wait`. */
  mark: () => string;
  wait: (from: string) => void;
  waiting: boolean;
  /** The last wait ended without new offers. */
  gaveUp: boolean;
}>({
  hold: () => {},
  mark: () => "",
  wait: () => {},
  waiting: false,
  gaveUp: false,
});

export const useDemoLive = () => useContext(Live);

export function DemoLive({
  arrival,
  failed = false,
  children,
}: {
  arrival: string;
  /** This read of the clinic failed: read again later, less often. */
  failed?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [following, setFollowing] = useState<Waiting | null>(null);
  const [held, hold] = useState(false);
  const current = useRef(arrival);
  current.current = arrival;

  const mark = useCallback(() => current.current, []);
  const wait = useCallback((from: string) => {
    setGaveUp(false);
    setWaiting({ from, since: Date.now() });
  }, []);

  // An offer arrived while a wave was awaited: the rest of the wave follows one by one, so read on
  // until it settles (nextRead) rather than stop at the first.
  const [settling, setSettling] = useState<number | null>(null);
  const lastArrival = useRef(arrival);
  useEffect(() => {
    if (arrival === lastArrival.current) return;
    lastArrival.current = arrival;
    setGaveUp(false);
    if (waiting || following || settling !== null) setSettling(Date.now());
    setWaiting(null);
    setFollowing(null);
  }, [arrival, waiting, following, settling]);

  // A patient answered on a page in the right pane: show it now, then follow for the next wave.
  useEffect(() => {
    const answered = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.kind !== OFFER_ANSWERED) return;
      router.refresh();
      setFollowing({ from: current.current, since: Date.now() });
    };
    window.addEventListener("message", answered);
    return () => window.removeEventListener("message", answered);
  }, [router]);

  useEffect(() => {
    if (held) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const plan = nextRead({
        now: Date.now(),
        waitingSince: waiting?.since ?? null,
        followingSince: following?.since ?? null,
        settlingSince: settling,
        failed,
      });
      if ("giveUp" in plan) {
        setWaiting(null);
        setGaveUp(true);
        return;
      }
      if ("stop" in plan) {
        setFollowing(null);
        setSettling(null);
        return;
      }
      timer = setTimeout(() => {
        router.refresh();
        schedule();
      }, plan.in);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [router, waiting, following, settling, failed, held]);

  return (
    <Live.Provider
      value={{ hold, mark, wait, waiting: waiting !== null, gaveUp }}
    >
      {/* While a reset empties the clinic, the panes rest dimmed. */}
      <div className="demo-live" data-held={held || undefined}>
        {children}
      </div>
    </Live.Provider>
  );
}

/** Three patients hopping one after another: a wave of offers on its way. */
export function WaveLoader() {
  const { waiting, gaveUp } = useDemoLive();
  const [sending, setSending] = useState(false);
  useEffect(() => {
    setSending(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSending(true), WEBHOOK_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  if (gaveUp) {
    return (
      <p className="pane-empty">
        Nabídky nedorazily: pro termín není komu nabídnout, nebo Medevio o
        zrušení nedalo vědět.
      </p>
    );
  }
  if (!waiting) return null;
  return (
    <output className="wave-loader">
      <span className="wave" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <svg key={i} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
        ))}
      </span>
      <span>{sending ? "Rozesílám nabídky…" : "Čekám na Medevio…"}</span>
    </output>
  );
}
