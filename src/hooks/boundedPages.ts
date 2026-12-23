// Long lists keep at most a fixed number of pages in memory (TanStack Query's `maxPages`), and a refresh refetches every
// page it holds – so a list scrolled 50 pages deep would refetch 50 pages on every live event. With the limit the oldest
// pages are dropped as new ones load.
//
// The catch: the page that is dropped is the FIRST one, and a refetch starts from the first page it still has. So when
// pages have been dropped, refreshing from where it is would silently lose the top of the list. In that case the list is
// reset and loaded again from the start instead (see useRestartIfTrimmed).
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";

/** Pages kept for the services and notification lists (20 each: about 200 rows). */
export const MAX_LIST_PAGES = 10;
/** Pages of chat history kept (30 messages each). Messages that arrive live are kept separately. */
export const MAX_CHAT_PAGES = 20;

/** True when the first page was dropped: the first page that is still held was fetched with a cursor, not from the start. */
export function hasDroppedHead(data: { pageParams: readonly unknown[] } | undefined): boolean {
  return data !== undefined && data.pageParams.length > 0 && data.pageParams[0] !== undefined;
}

/**
 * Returns a `refetch` that starts the list again from the first page when its first pages were dropped (and a plain
 * refetch otherwise), and does that once automatically when the screen opens on such a list.
 */
export function useRestartIfTrimmed(queryKey: QueryKey, refetch: () => Promise<unknown>): () => Promise<unknown> {
  const queryClient = useQueryClient();
  const keyId = JSON.stringify(queryKey);
  // The key only changes when its text does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const key = useMemo(() => queryKey, [keyId]);

  const restart = useCallback(() => queryClient.resetQueries({ queryKey: key, exact: true }), [queryClient, key]);

  useEffect(() => {
    if (hasDroppedHead(queryClient.getQueryData<{ pageParams: unknown[] }>(key))) void restart();
  }, [queryClient, key, restart]);

  return useCallback(
    () => (hasDroppedHead(queryClient.getQueryData<{ pageParams: unknown[] }>(key)) ? restart() : refetch()),
    [queryClient, key, restart, refetch],
  );
}
