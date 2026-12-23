import { useIsMutating } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LoaderOverlay } from "./SahLoader";

/** A change that finishes within this many milliseconds shows no loader at all, so quick saves don't flash. */
const SHOW_AFTER_MS = 300;

/**
 * Covers the screen with the S@H loader while any change (booking, saving, cancelling, paying…) is on its way to the
 * API. One of these sits in the root layout; every TanStack Query mutation is counted. A mutation that should stay
 * invisible (marking a notification read) sets `meta: { silent: true }`.
 */
export function WorkOverlay() {
  const busy = useIsMutating({ predicate: (mutation) => mutation.meta?.silent !== true }) > 0;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setVisible(false);
    };
  }, [busy]);

  return <LoaderOverlay visible={busy && visible} />;
}
