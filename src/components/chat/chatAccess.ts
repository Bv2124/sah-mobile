// Whether a service shows a chat button, and what it says. No react-native imports, so vitest can test it in node.
import type { ServiceDetail } from "@/types/api";

/**
 * - "write": the chat is open – the API lists `chat` in `allowedActions` (this is the only place the decision is made).
 * - "read": the service has ended and had a technician, so there may be a conversation to look back on.
 * - "none": nothing to show (no technician yet, or the person has no part in the conversation).
 */
export type ChatAccess = "write" | "read" | "none";

export const CHAT_BUTTON_LABEL: Record<Exclude<ChatAccess, "none">, string> = {
  write: "Chat",
  read: "View chat history",
};

export function chatAccess(service: Pick<ServiceDetail, "status" | "allowedActions" | "primary">): ChatAccess {
  if (service.allowedActions.includes("chat")) return "write";
  const ended = service.status === "COMPLETED" || service.status === "CANCELLED";
  return ended && service.primary !== null ? "read" : "none";
}
