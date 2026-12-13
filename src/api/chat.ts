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
