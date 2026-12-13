// The words and times of a chat screen. Pure (no react-native), so vitest can test them in node.
import { formatInTimeZone } from "date-fns-tz";
import type { Role } from "@/types/api";
import { APP_TIMEZONE, formatDateTime, formatTime } from "@/utils/time";
import type { ThreadItem } from "./threadModel";

/** The longest message the server accepts. */
export const CHAT_MAX = 1000;
/** The counter only appears when a message gets long, so it never nags. */
export const COUNTER_FROM = 900;

export const CHAT_CLOSED_NOTICE = "You can still read this chat, but new messages can't be sent while the service isn't active.";
export const NO_MESSAGES_TEXT = "No messages yet. Write the first one below.";
export const NO_HISTORY_TEXT = "No messages were sent for this service.";
export const OFFLINE_CHAT_NOTICE = "You're offline. You can read the messages on this screen, but sending needs a connection.";

const ROLE_WORDS: Record<Role, string> = {
  CLIENT: "Client",
  TECHNICIAN: "Technician",
  TRAINEE: "Trainee",
  COORDINATOR: "S@H staff",
  ADMIN: "S@H staff",
};

export const roleLabel = (role: Role): string => ROLE_WORDS[role];

/** "14:05" for today, "Tue 9 Dec, 14:05" for another day (Asia/Kolkata). */
export function bubbleTime(iso: string, now: Date = new Date()): string {
  const sameDay = formatInTimeZone(iso, APP_TIMEZONE, "yyyy-MM-dd") === formatInTimeZone(now, APP_TIMEZONE, "yyyy-MM-dd");
  return sameDay ? formatTime(iso) : formatDateTime(iso);
}

/** "950 of 1000" once the message is long; nothing before that. */
export function counterText(length: number): string | null {
  return length >= COUNTER_FROM ? `${length} of ${CHAT_MAX}` : null;
}

/** A message the person can send: some text, and not over the limit. */
export const canSend = (text: string): boolean => text.trim().length > 0 && text.length <= CHAT_MAX;

/** What a screen reader says for one bubble: who, what, when – and whether it is still being sent or failed. */
export function bubbleLabel(item: ThreadItem, myId: string | undefined, now: Date = new Date()): string {
  if (item.kind === "pending") {
    const { body, state, error } = item.pending;
    return state === "sending" ? `You: ${body}. Sending.` : `You: ${body}. Not sent. ${error ?? ""}`.trim();
  }
  const { message } = item;
  const who = message.senderId === myId ? "You" : `${message.senderName}, ${roleLabel(message.senderRole)}`;
  return `${who}: ${message.body}. ${bubbleTime(message.createdAt, now)}.`;
}

/** The day heading above the first message of a day: "Today", "Yesterday" or "Tue 9 Dec" – or null if the previous message was the same day. */
export function dayDivider(iso: string, previousIso: string | null, now: Date = new Date()): string | null {
  const day = (value: string | Date) => formatInTimeZone(value, APP_TIMEZONE, "yyyy-MM-dd");
  if (previousIso !== null && day(previousIso) === day(iso)) return null;
  const today = day(now);
  const yesterday = day(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const target = day(iso);
  if (target === today) return "Today";
  if (target === yesterday) return "Yesterday";
  return formatInTimeZone(iso, APP_TIMEZONE, "EEE d MMM");
}
