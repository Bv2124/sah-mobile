import { useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";

/**
 * True while this screen is the one on top. A screen that is covered by another (the service screen behind its chat) stays
 * mounted, so its timers and refetch intervals would keep running for nothing: use the result to switch polling off
 * (`refetchInterval: focused ? ms : false`). When the screen comes back to the front, `refetch` runs once to catch up.
 */
export function useFocusPolling(refetch: () => unknown): boolean {
  const focused = useIsFocused();
  const wasFocused = useRef(focused);
  const latest = useRef(refetch);
  useEffect(() => {
    latest.current = refetch;
  }, [refetch]);
  useEffect(() => {
    if (focused && !wasFocused.current) void latest.current();
    wasFocused.current = focused;
  }, [focused]);
  return focused;
}
