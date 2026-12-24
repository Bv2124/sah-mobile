import { useInfiniteQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMessages, getMessagesAfter } from "@/api/chat";
import { catchUpMessages } from "@/components/chat/catchUp";
import { ApiError, errorMessage } from "@/api/errors";
import {
  buildThread,
  isRetryable,
  markFailed,
  markSending,
  mergeMessages,
  newPending,
  removePending,
  type PendingBubble,
} from "@/components/chat/threadModel";
import { MAX_CHAT_PAGES, useRestartIfTrimmed } from "./boundedPages";
import { useOnConnected, useServiceRoom, useSocketEvent } from "@/realtime/hooks";
import { NOT_CONNECTED_MESSAGE } from "@/realtime/RealtimeConnection";
import { useRealtime } from "@/realtime/SocketProvider";
import type { ChatSendResult } from "@/realtime/types";
import type { ChatMessage } from "@/types/api";

/**
 * Everything a chat screen needs for one service: the history (newest page first; older pages on request), messages that
 * arrive while it is open, and this phone's own messages from "Sending…" until the server has them.
 *
 * Sending is safe to repeat: each message carries an id made up here, and the server returns the saved message instead of
 * saving it twice. So Retry after a dropped connection can never post a message two times.
 */
export function useChatThread(serviceId: string) {
  const { connection } = useRealtime();
  const history = useInfiniteQuery({
    queryKey: ["chat", serviceId],
    queryFn: ({ pageParam }) => getMessages(serviceId, pageParam),
    initialPageParam: undefined as string | undefined,
    // The server's first page is the newest; its nextCursor leads to the page of older messages.
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: serviceId.length > 0,
    maxPages: MAX_CHAT_PAGES,
  });
  const refetchHistory = useRestartIfTrimmed(["chat", serviceId], history.refetch);
  const [live, setLive] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<PendingBubble[]>([]);

  // New messages arrive through the service's room; after being away, fetch what was missed.
  useServiceRoom(serviceId);
  useSocketEvent("chat:new", (message) => {
    if (message.serviceId === serviceId) setLive((current) => mergeMessages(current, [message]));
  });

  const messages = useMemo(
    () => mergeMessages(history.data?.pages.flatMap((page) => page.items) ?? [], live),
    [history.data, live],
  );
  const knownIds = useRef<ReadonlySet<string>>(new Set());
  const newestId = useRef<string | null>(null);
  useEffect(() => {
    knownIds.current = new Set(messages.map((m) => m.id));
    newestId.current = messages.length > 0 ? messages[messages.length - 1]!.id : null;
  }, [messages]);

  // After being away, fetch only the messages after the newest one on screen (`after=<id>`) and add them, not every page
  // that is loaded. With nothing on screen, or if the API doesn't know that message, the newest page is fetched instead;
  // if far too much was missed, the whole history is loaded again.
  useOnConnected(() => {
    if (serviceId.length === 0) return;
    if (history.data === undefined) void refetchHistory(); // nothing loaded yet (opened without a signal)
    catchUpMessages(
      { fetchFirst: () => getMessages(serviceId), fetchAfter: (afterId) => getMessagesAfter(serviceId, afterId) },
      newestId.current,
      knownIds.current,
    )
      .then((result) => {
        if (result.kind === "reload") void refetchHistory();
        else setLive((current) => mergeMessages(current, result.messages));
      })
      .catch(() => undefined); // the next reconnect, or pulling to refresh, tries again
  });
  const thread = useMemo(() => buildThread(messages, pending), [messages, pending]);

  const deliver = useCallback(
    async (clientMessageId: string, body: string) => {
      try {
        if (!connection) throw new ApiError("NETWORK", NOT_CONNECTED_MESSAGE);
        const result = await connection.request<ChatSendResult>("chat:send", { serviceId, body, clientMessageId });
        setLive((current) => mergeMessages(current, [result.message]));
        setPending((current) => removePending(current, clientMessageId));
      } catch (error) {
        const code = error instanceof ApiError ? error.code : "UNKNOWN";
        setPending((current) => markFailed(current, clientMessageId, errorMessage(error), isRetryable(code)));
      }
    },
    [connection, serviceId],
  );

  const send = useCallback(
    (body: string) => {
      const text = body.trim();
      if (text.length === 0) return;
      const clientMessageId = randomUUID();
      setPending((current) => [...current, newPending(clientMessageId, text, new Date())]);
      void deliver(clientMessageId, text);
    },
    [deliver],
  );

  const retry = useCallback(
    (clientMessageId: string) => {
      const bubble = pending.find((p) => p.clientMessageId === clientMessageId);
      if (!bubble) return;
      setPending((current) => markSending(current, clientMessageId));
      void deliver(clientMessageId, bubble.body);
    },
    [pending, deliver],
  );

  const dismiss = useCallback((clientMessageId: string) => setPending((current) => removePending(current, clientMessageId)), []);

  return {
    thread,
    send,
    retry,
    dismiss,
    isPending: history.isPending,
    isError: history.isError,
    error: history.error,
    refetch: refetchHistory,
    isRefetching: history.isRefetching,
    hasEarlier: history.hasNextPage,
    loadingEarlier: history.isFetchingNextPage,
    loadEarlier: () => void history.fetchNextPage(),
  };
}
