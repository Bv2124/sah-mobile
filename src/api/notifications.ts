import type { AppNotification, NotificationPage, UnreadCount } from "@/types/api";
import { request } from "./client";

export const NOTIFICATION_PAGE_SIZE = 20;

/** The signed-in person's notifications, newest first. */
export function listNotifications(cursor?: string) {
  const query = new URLSearchParams({ limit: String(NOTIFICATION_PAGE_SIZE) });
  if (cursor) query.set("cursor", cursor);
  return request<NotificationPage>(`/notifications?${query.toString()}`);
}

/** How many are unread (the number on the bell). */
export const getUnreadCount = () => request<UnreadCount>("/notifications/unread-count");

/** Marks one read. Asking again changes nothing. */
export const markNotificationRead = (id: string) =>
  request<AppNotification>(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST", body: {} });

/** Marks everything read; says how many it changed. */
export const markAllNotificationsRead = () => request<{ updated: number }>("/notifications/read-all", { method: "POST", body: {} });
