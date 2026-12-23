// What the notification screens decide, as plain functions (no react-native), so vitest can check each rule.
// The words themselves – titles and bodies – are written by the server (api/src/config/notificationText.ts); the app only
// chooses an icon, a time label and where a tap goes.
import type { InfiniteData } from "@tanstack/react-query";
import type { AppNotification, NotificationPage, Role } from "@/types/api";
import { formatDateTime } from "@/utils/time";

// ─── The bell ────────────────────────────────────────────────────────

/** "" for none, "1" … "99", then "99+": a badge that never grows wider than three characters. */
export function unreadBadgeText(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "";
  return count > 99 ? "99+" : String(Math.floor(count));
}

/** What a screen reader says for the bell – the number is in words, not only in the badge. */
export function bellLabel(count: number): string {
  const text = unreadBadgeText(count);
  if (text === "") return "Notifications";
  return `Notifications, ${text === "99+" ? "more than 99" : text} unread`;
}

// ─── A notification ──────────────────────────────────────────────────

export type NotificationKind = "reminder" | "noShow" | "assignment" | "progress" | "request" | "payment" | "review" | "training" | "account" | "other";

const ASSIGNMENT_TYPES = new Set([
  "service.assigned",
  "service.technician_assigned",
  "service.technician_changed",
  "service.removed",
  "service.co_tech_added",
]);

/** Groups the server's dotted types into the few icons the app has. An unknown type is "other", never an error. */
export function notificationKind(type: string): NotificationKind {
  if (type === "service.reminder") return "reminder";
  // "The technician hasn't started" – 30 minutes after the start time with no start (docs/SPEC.md §10).
  if (type === "service.no_show") return "noShow";
  if (ASSIGNMENT_TYPES.has(type)) return "assignment";
  const area = type.split(".")[0];
  switch (area) {
    case "service":
      return "progress";
    case "request":
      return "request";
    case "payment":
    case "payout":
      return "payment";
    case "review":
      return "review";
    case "training":
      return "training";
    case "account":
      return "account";
    default:
      return "other";
  }
}

/**
 * Where tapping a notification goes: the service it is about, inside the person's own part of the app. Notifications that
 * aren't about a service, and people who don't use the app for services (staff), get null – the tap only marks it read.
 */
export function serviceRoute(role: Role | undefined, serviceId: string | null): string | null {
  if (!serviceId) return null;
  const id = encodeURIComponent(serviceId);
  switch (role) {
    case "CLIENT":
      return `/client/service/${id}`;
    case "TECHNICIAN":
      return `/technician/service/${id}`;
    case "TRAINEE":
      return `/trainee/service/${id}`;
    default:
      return null;
  }
}

/** "Just now", "5 minutes ago", "3 hours ago", then the day and time in Asia/Kolkata. */
export function whenText(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  return formatDateTime(iso);
}

/** What a screen reader says for one row: whether it is unread comes first, then the words and the time. */
export function notificationLabel(n: AppNotification, now: Date = new Date()): string {
  return [n.readAt ? "" : "Unread", n.title, n.body, whenText(n.createdAt, now)].filter(Boolean).join(". ");
}

// ─── Keeping the saved list right without asking the server again ────
// The list is a TanStack "infinite" query: pages of notifications, newest first. These return a new value (or the same
// one when nothing changes), so React Query only updates screens that really changed.

export type NotificationPages = InfiniteData<NotificationPage, string | undefined>;

const mapItems = (data: NotificationPages, change: (items: AppNotification[]) => AppNotification[]): NotificationPages => ({
  ...data,
  pages: data.pages.map((page) => ({ ...page, items: change(page.items) })),
});

/** A notification that has just arrived goes to the top. One that is already there (pushed, then fetched) isn't added twice. */
export function prependNotification(data: NotificationPages | undefined, notification: AppNotification): NotificationPages | undefined {
  if (!data || data.pages.length === 0) return data;
  if (data.pages.some((page) => page.items.some((item) => item.id === notification.id))) return data;
  const [first, ...rest] = data.pages;
  return { ...data, pages: [{ ...first!, items: [notification, ...first!.items] }, ...rest] };
}

/** Marks one read in every page (a read time that is already set is kept). */
export function markReadInPages(data: NotificationPages | undefined, id: string, readAt: string): NotificationPages | undefined {
  if (!data) return data;
  return mapItems(data, (items) => items.map((item) => (item.id === id && !item.readAt ? { ...item, readAt } : item)));
}

/** Marks everything read. */
export function markAllReadInPages(data: NotificationPages | undefined, readAt: string): NotificationPages | undefined {
  if (!data) return data;
  return mapItems(data, (items) => items.map((item) => (item.readAt ? item : { ...item, readAt })));
}
