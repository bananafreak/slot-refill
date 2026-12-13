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

// Keeps the demo live (ticket 10): it reads the clinic again every few seconds while the tab is
// visible, so a cancel's offers and a patient's Beru show up without a click. After a cancel it
// waits for the offers, faster, and shows the wave until they come.

/** Quiet reading while nothing is awaited; a patient's click shows up within this. */
const CALM_MS = 6_000;
/** Reading while a cancel's offers are awaited. */
const WAITING_MS = 2_000;
/** Medevio's webhook and the run take seconds; past this the wave stops. */
const GIVE_UP_MS = 30_000;
/** The webhook usually lands within this; then the run sends the offers. */
const WEBHOOK_MS = 3_000;

type Waiting = { from: string; since: number };

const Live = createContext<{
  wait: () => void;
  waiting: boolean;
  /** Changes when the steps or the offers do; open patient pages reload then. */
  version: string;
}>({
  wait: () => {},
  waiting: false,
  version: "",
});

export const useDemoLive = () => useContext(Live);

/** `version` changes when the steps or the offers do: what a cancel waits for. */
export function DemoLive({
  version,
  children,
}: {
  version: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const current = useRef(version);
  current.current = version;

  const wait = useCallback(
    () => setWaiting({ from: current.current, since: Date.now() }),
    [],
  );

  useEffect(() => {
    if (waiting && version !== waiting.from) setWaiting(null);
  }, [version, waiting]);

  useEffect(() => {
    const every = waiting ? WAITING_MS : CALM_MS;
    const timer = setInterval(() => {
      if (waiting && Date.now() - waiting.since > GIVE_UP_MS) {
        setWaiting(null);
        return;
      }
      if (document.visibilityState === "visible") router.refresh();
    }, every);
    return () => clearInterval(timer);
  }, [router, waiting]);

  return (
    <Live.Provider value={{ wait, waiting: waiting !== null, version }}>
      {children}
    </Live.Provider>
  );
}

/** Three patients hopping one after another: a wave of offers on its way. */
export function WaveLoader() {
  const { waiting } = useDemoLive();
  const [sending, setSending] = useState(false);
  useEffect(() => {
    setSending(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSending(true), WEBHOOK_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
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
