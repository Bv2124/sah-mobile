import { useRouter } from "expo-router";
import { useCallback, useRef } from "react";

/** A second tap within this time is ignored, so a double tap doesn't open the same screen twice. */
const COOLDOWN_MS = 800;

/** `open(path)` goes to a screen, but ignores a second call right after the first. */
export function usePushOnce(): (path: string) => void {
  const router = useRouter();
  const last = useRef(0);
  return useCallback(
    (path: string) => {
      const now = Date.now();
      if (now - last.current < COOLDOWN_MS) return;
      last.current = now;
      router.push(path);
    },
    [router],
  );
}
