// Keeps live updates from turning into a storm of requests. A busy day can push many "service:updated" events in a row,
// and each used to refetch every page of every list. Now lists are refreshed once, a moment after the last event, and
// only the lists and screens that actually exist.
import type { QueryKey } from "@tanstack/react-query";
import { queryClient } from "./queryClient";

/** How long to wait after the last event before the lists are refreshed. */
export const LIST_REFRESH_MS = 2_000;

/**
 * Everything that can be answered from a saved copy or can have changed while the phone had no connection – refreshed
 * when it comes back. (Not the whole cache: training, availability and the rest refresh when their screen opens.)
 */
export const AFTER_RECONNECT_KEYS: readonly QueryKey[] = [
  ["services"],
  ["service"],
  ["payments"],
  ["payouts"],
  ["notifications"],
  ["chat"],
  ["meta"],
];

/** The money lists: what was paid or is owed can change when a service does. */
export const MONEY_KEYS: readonly QueryKey[] = [["payments"], ["payouts"]];

export interface Invalidator {
  invalidateQueries(filters: { queryKey: QueryKey; refetchType?: "none" }): unknown;
}

/** Collects "refresh this" requests and runs each distinct one once, `delayMs` after the most recent request (trailing debounce). */
export function createCoalescer(client: Invalidator, delayMs: number = LIST_REFRESH_MS) {
  const pending = new Map<string, QueryKey>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const run = () => {
    timer = null;
    const keys = [...pending.values()];
    pending.clear();
    for (const queryKey of keys) void client.invalidateQueries({ queryKey });
  };

  return {
    /** Refresh `keys` soon: repeated requests inside the window become one. */
    later(...keys: readonly QueryKey[]): void {
      for (const key of keys) pending.set(JSON.stringify(key), key);
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(run, delayMs);
    },
    /** Refresh what is waiting right now. */
    flush(): void {
      if (timer !== null) clearTimeout(timer);
      if (pending.size > 0) run();
      timer = null;
    },
    /** Forget what is waiting (sign-out). */
    cancel(): void {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending.clear();
    },
  };
}

/** The app's one coalescer. */
export const listRefresh = createCoalescer(queryClient);

/** Refreshes the things that matter after the connection came back, once each. */
export function refreshAfterReconnect(client: Invalidator = queryClient): void {
  // An open chat fetches just the messages it missed (useChat), so chats are only marked stale, not reloaded page by page.
  for (const queryKey of AFTER_RECONNECT_KEYS) {
    void client.invalidateQueries(queryKey[0] === "chat" ? { queryKey, refetchType: "none" } : { queryKey });
  }
}
