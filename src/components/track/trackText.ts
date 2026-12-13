// The words on the "Track technician" screen. Pure, so vitest can test them in node.
import type { LocationPoint, ServiceDetail } from "@/types/api";
import { formatDateTime, formatTime, sameDayInKolkata } from "@/utils/time";

/** A position older than this, while the window is open, is flagged: the technician's phone may have lost its signal. */
export const STALE_AFTER_MS = 120_000;

export const NO_POINT_TEXT = "Your technician hasn't shared their location yet. It will appear here as soon as they do.";
export const STALE_TEXT = "We haven't had a new position for a while. The technician's phone may have no signal.";
export const NO_TECHNICIAN_TEXT = "Live location will be available once a technician is assigned.";
export const OFFLINE_TRACK_TEXT = "You're offline, so the position may be out of date. It will update when you're back online.";

/** "Updated just now", "Updated 20 seconds ago", "Updated 3 minutes ago", "Updated 2 hours ago", or the date and time. */
export function agoText(updatedAt: string, now: Date): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - new Date(updatedAt).getTime()) / 1000));
  if (seconds < 5) return "Updated just now";
  if (seconds < 60) return `Updated ${seconds} seconds ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Updated ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Updated ${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  return `Updated ${formatDateTime(updatedAt)}`;
}

/** "Live location from 14:00" – with the day when it isn't today, e.g. "Live location from Wed 10 Dec, 06:00". */
export function liveFromText(availableFrom: string, now: Date): string {
  return `Live location from ${sameDayInKolkata(availableFrom, now) ? formatTime(availableFrom) : formatDateTime(availableFrom)}`;
}

export const isStale = (point: Pick<LocationPoint, "updatedAt">, now: Date): boolean =>
  now.getTime() - new Date(point.updatedAt).getTime() > STALE_AFTER_MS;

/** The newest of two positions (a late or repeated push must never move the marker backwards). */
export function newerPoint(current: LocationPoint | null | undefined, incoming: LocationPoint): LocationPoint {
  if (!current) return incoming;
  return new Date(incoming.updatedAt).getTime() >= new Date(current.updatedAt).getTime() ? incoming : current;
}

type HintService = Pick<ServiceDetail, "status" | "allowedActions" | "primary" | "locationWindow">;

/**
 * Why the client can't track yet, in words – only for a service that has a technician and is waiting for the window:
 * "Live location from 14:00". Nothing when tracking is open (the button is shown instead) or no longer applies.
 */
export function locationHint(service: HintService, now: Date): string | null {
  if (service.allowedActions.includes("track")) return null;
  if (service.primary === null || service.locationWindow.open) return null;
  if (service.status !== "ASSIGNED" && service.status !== "IN_PROGRESS" && service.status !== "ON_HOLD") return null;
  return liveFromText(service.locationWindow.availableFrom, now);
}

/** What the map says for people who can't see it. */
export function mapSummary(technicianName: string | null, hasPoint: boolean): string {
  return hasPoint && technicianName
    ? `Map showing the home address and where ${technicianName} is now.`
    : "Map showing the home address. The technician's position will appear when they share it.";
}
