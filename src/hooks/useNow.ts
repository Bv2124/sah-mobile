import { useEffect, useState } from "react";

/** The current time, refreshed every `intervalMs` – for text like "Updated 20 seconds ago" that must keep moving. */
export function useNow(intervalMs = 10_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
