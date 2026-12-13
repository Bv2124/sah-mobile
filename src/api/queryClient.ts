import { QueryClient } from "@tanstack/react-query";

/**
 * One QueryClient for the app (the root layout provides it; the offline code uses it to refresh screens after a sync).
 *
 * `networkMode: "always"`: a request is attempted even when the phone says it is offline, so the offline code can answer
 * from the saved copy instead of the query waiting for a connection that never comes.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});
