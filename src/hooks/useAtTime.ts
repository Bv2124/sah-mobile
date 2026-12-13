import { useEffect, useRef } from "react";

/** The longest a timer can wait (about 24.8 days). A later moment waits this long once, which is harmless: callers refetch. */
const MAX_TIMER_MS = 2_147_483_647;
/** A moment of slack, so the server's clock has certainly passed the time when we ask it. */
const SLACK_MS = 1_000;

/** Runs `run` once when `iso` arrives (nothing if it is empty or has already passed). The latest `run` is the one called. */
export function useAtTime(iso: string | null | undefined, run: () => void): void {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  }, [run]);
  useEffect(() => {
    if (!iso) return;
    const wait = new Date(iso).getTime() - Date.now();
    if (!Number.isFinite(wait) || wait <= 0) return;
    const timer = setTimeout(() => latest.current(), Math.min(wait + SLACK_MS, MAX_TIMER_MS));
    return () => clearTimeout(timer);
  }, [iso]);
}
