import type { ChatPage } from "@/types/api";
import { request } from "./client";

/** How many messages one page holds. */
export const CHAT_PAGE_SIZE = 30;

/**
 * The chat history of a service. The first page is the newest messages; pass the previous page's `nextCursor` for the
 * messages before it. Inside a page the messages are oldest → newest. Sending is not here: messages go over the live
 * connection (src/realtime), which answers whether each one was saved.
 */
export const getMessages = (serviceId: string, cursor?: string) =>
  request<ChatPage>(
    `/services/${encodeURIComponent(serviceId)}/messages?limit=${CHAT_PAGE_SIZE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
  );

/**
 * Catching up after being offline: the messages NEWER than `afterId`, oldest first, one page at a time. `nextCursor` is the
 * id to pass as the next `after` while there are more, and null once the newest message has been reached. An `after` that
 * isn't a message of this service is a 400 with `fields.after`.
 */
export const getMessagesAfter = (serviceId: string, afterId: string) =>
  request<ChatPage>(`/services/${encodeURIComponent(serviceId)}/messages?limit=${CHAT_PAGE_SIZE}&after=${encodeURIComponent(afterId)}`);
