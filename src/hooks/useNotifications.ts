import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getUnreadCount, listNotifications, markAllNotificationsRead, markNotificationRead } from "@/api/notifications";
import {
  markAllReadInPages,
  markReadInPages,
  prependNotification,
  type NotificationPages,
} from "@/components/notifications/notificationModel";
import { useIsLive, useOnConnected, useSocketEvent } from "@/realtime/hooks";
import { MAX_LIST_PAGES, useRestartIfTrimmed } from "./boundedPages";

/** Every notification query starts with this, so one `invalidateQueries` refreshes the list and the bell together. */
const ALL = ["notifications"] as const;
const LIST = ["notifications", "list"] as const;
const COUNT = ["notifications", "unread-count"] as const;

/** Without the live connection the bell checks this often; with it, pushes keep it right and this is not needed. */
const COUNT_POLL_MS = 60_000;

/** The person's notifications, newest first, a page at a time. */
export function useNotificationList() {
  const query = useInfiniteQuery({
    queryKey: LIST,
    queryFn: ({ pageParam }) => listNotifications(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    // Opening the screen always checks for what came while it was closed.
    staleTime: 0,
    maxPages: MAX_LIST_PAGES,
  });
  const refetch = useRestartIfTrimmed(LIST, query.refetch);
  return { ...query, refetch: refetch as typeof query.refetch };
}

/** The number on the bell. */
export function useUnreadCount(): number {
  const live = useIsLive();
  const query = useQuery({
    queryKey: COUNT,
    queryFn: getUnreadCount,
    select: (data) => data.count,
    refetchInterval: live ? false : COUNT_POLL_MS,
  });
  return query.data ?? 0;
}

/** Marks one read. The list on screen changes straight away; the bell asks the server for its number. */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    meta: { silent: true }, // a quiet background change: no page-wide loader
    onSuccess: (updated) => {
      queryClient.setQueryData<NotificationPages>(LIST, (data) => markReadInPages(data, updated.id, updated.readAt ?? new Date().toISOString()));
      void queryClient.invalidateQueries({ queryKey: COUNT });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    meta: { silent: true },
    onSuccess: () => {
      queryClient.setQueryData<NotificationPages>(LIST, (data) => markAllReadInPages(data, new Date().toISOString()));
      queryClient.setQueryData(COUNT, { count: 0 });
      void queryClient.invalidateQueries({ queryKey: COUNT });
    },
  });
}

/**
 * Keeps notifications current for as long as someone is signed in (mounted once, in the root layout):
 * - a pushed notification goes to the top of the list at once, and the bell asks the server for its number (one tiny
 *   request – the count is never guessed, so it can't drift);
 * - after the connection comes back, both are fetched again, because pushes sent while away are not replayed.
 */
export function useNotificationSync(): void {
  const queryClient = useQueryClient();
  useSocketEvent("notification:new", (notification) => {
    queryClient.setQueryData<NotificationPages>(LIST, (data) => prependNotification(data, notification));
    void queryClient.invalidateQueries({ queryKey: COUNT });
  });
  useOnConnected(() => void queryClient.invalidateQueries({ queryKey: ALL }));
}
