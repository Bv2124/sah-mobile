// What a chat screen shows, worked out from plain data – no react-native imports, so vitest can test it in node.
//
// A thread is the server's messages (oldest → newest) followed by this phone's own messages that haven't been confirmed
// yet. A message is first drawn as "Sending…"; when the server confirms it (the answer to chat:send, or the chat:new
// that follows) the server's copy replaces it – matched by the clientMessageId this app made up.
import type { ChatMessage } from "@/types/api";

export interface PendingBubble {
  clientMessageId: string;
  body: string;
  state: "sending" | "failed";
  /** Why it failed, in plain words. */
  error: string | null;
  /** False when sending again can't help (the chat has closed, or the message isn't acceptable). */
  retryable: boolean;
  createdAt: string;
}

export type ThreadItem =
  | { kind: "message"; key: string; message: ChatMessage }
  | { kind: "pending"; key: string; pending: PendingBubble };

/** Oldest → newest. Messages with the same id are one message (history and live pushes overlap). */
export function mergeMessages(...lists: readonly ChatMessage[][]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const list of lists) for (const message of list) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : a.createdAt < b.createdAt ? -1 : 1));
}

/** The server's messages, then the ones still waiting – except those the server already has. */
export function buildThread(server: readonly ChatMessage[], pending: readonly PendingBubble[]): ThreadItem[] {
  const confirmed = new Set(server.flatMap((m) => (m.clientMessageId ? [m.clientMessageId] : [])));
  return [
    ...server.map((message): ThreadItem => ({ kind: "message", key: message.id, message })),
    ...pending
      .filter((p) => !confirmed.has(p.clientMessageId))
      .map((p): ThreadItem => ({ kind: "pending", key: `pending-${p.clientMessageId}`, pending: p })),
  ];
}

/** Errors where sending the same message again can't work. Everything else (no connection, too slow, a busy moment) can. */
const FINAL_CODES: ReadonlySet<string> = new Set(["CHAT_CLOSED", "FORBIDDEN", "NOT_FOUND", "VALIDATION_ERROR", "UNAUTHENTICATED"]);

export const isRetryable = (code: string): boolean => !FINAL_CODES.has(code);

export function newPending(clientMessageId: string, body: string, now: Date): PendingBubble {
  return { clientMessageId, body, state: "sending", error: null, retryable: true, createdAt: now.toISOString() };
}

export const markFailed = (list: readonly PendingBubble[], clientMessageId: string, error: string, retryable: boolean): PendingBubble[] =>
  list.map((p) => (p.clientMessageId === clientMessageId ? { ...p, state: "failed", error, retryable } : p));

export const markSending = (list: readonly PendingBubble[], clientMessageId: string): PendingBubble[] =>
  list.map((p) => (p.clientMessageId === clientMessageId ? { ...p, state: "sending", error: null } : p));

export const removePending = (list: readonly PendingBubble[], clientMessageId: string): PendingBubble[] =>
  list.filter((p) => p.clientMessageId !== clientMessageId);
