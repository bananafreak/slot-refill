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
import { nextRead } from "@/lib/demo/live";

// Keeps the demo live (ticket 10): it reads the clinic again every few seconds while someone uses
// the visible tab, so a cancel's offers and a patient's Beru show up without a click. After a
// cancel it waits for the offers, faster, and shows the wave until they come. When to read is
// decided by nextRead (lib/demo/live.ts).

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
  const [idle, setIdle] = useState(false);
  const [held, hold] = useState(false);
  const current = useRef(arrival);
  current.current = arrival;
  const lastActivity = useRef(Date.now());

  const mark = useCallback(() => current.current, []);
  const wait = useCallback((from: string) => {
    setGaveUp(false);
    setWaiting({ from, since: Date.now() });
  }, []);

  const lastArrival = useRef(arrival);
  useEffect(() => {
    if (waiting && arrival !== waiting.from) setWaiting(null);
    if (arrival !== lastArrival.current) setGaveUp(false);
    lastArrival.current = arrival;
  }, [arrival, waiting]);

  // Any use of the page keeps it reading, and wakes it after an idle stop.
  useEffect(() => {
    const active = () => {
      lastActivity.current = Date.now();
      setIdle(false);
    };
    const events = [
      "pointermove",
      "pointerdown",
      "keydown",
      "visibilitychange",
    ];
    for (const event of events) window.addEventListener(event, active);
    return () => {
      for (const event of events) window.removeEventListener(event, active);
    };
  }, []);

  useEffect(() => {
    if (idle || held) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const plan = nextRead({
        now: Date.now(),
        waitingSince: waiting?.since ?? null,
        lastActivity: lastActivity.current,
        failed,
      });
      if ("giveUp" in plan) {
        setWaiting(null);
        setGaveUp(true);
        return;
      }
      if ("idle" in plan) {
        setIdle(true);
        return;
      }
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") router.refresh();
        schedule();
      }, plan.in);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [router, waiting, failed, idle, held]);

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
