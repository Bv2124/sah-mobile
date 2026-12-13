// What the technician's "share my location" card shows, decided from plain facts. Pure, so vitest can test it in node.
import type { ServiceDetail } from "@/types/api";

/**
 * Whether this phone should be sharing its position for this service right now: only the technician leading it (a
 * trainee on a sample service counts), only while the API says the live-location window is open, and only while the
 * service is still being worked on (so completing it – even without a signal – stops sharing straight away).
 */
export function sharesLocation(service: Pick<ServiceDetail, "myRole" | "status" | "locationWindow">): boolean {
  const working = service.status === "ASSIGNED" || service.status === "IN_PROGRESS" || service.status === "ON_HOLD";
  return service.myRole === "PRIMARY" && service.locationWindow.open && working;
}

/** What the phone's location permission allows. "unknown" until it has been checked. */
export type PermissionState = "unknown" | "granted" | "ask" | "denied" | "blocked";

/** From expo-location's permission answer: not asked yet → ask; refused but can be asked again → denied; refused for good → blocked. */
export function toPermissionState(response: { status: string; granted: boolean; canAskAgain: boolean }): PermissionState {
  if (response.granted) return "granted";
  if (response.status === "undetermined") return "ask";
  return response.canAskAgain ? "denied" : "blocked";
}

export type SharingState =
  | "off" //          nothing to do for this service right now – the card is not shown
  | "ask" //          explain why, then ask for permission
  | "denied" //       permission refused, but can be asked again
  | "blocked" //      permission refused in the phone's settings
  | "starting" //     permission given; waiting for the first position to go out
  | "sharing" //      positions are going out
  | "paused" //       the app is in the background (sharing only happens while it is open)
  | "unavailable" //  the phone can't find its position (location turned off, no signal from satellites…)
  | "stopped" //      the person tapped Stop
  | "ended"; //       the server said sharing is over for this service

export interface SharingFacts {
  eligible: boolean;
  /** False after the person taps "Stop sharing". */
  wanted: boolean;
  permission: PermissionState;
  appActive: boolean;
  /** The server ended sharing (window closed, no longer their service). */
  ended: boolean;
  /** The phone couldn't read its position. */
  failed: boolean;
  /** The server has accepted at least one position since this screen opened. */
  sent: boolean;
}

export function sharingState(f: SharingFacts): SharingState {
  if (!f.eligible) return "off";
  if (f.ended) return "ended";
  if (!f.wanted) return "stopped";
  switch (f.permission) {
    case "unknown":
      return "starting";
    case "ask":
      return "ask";
    case "denied":
      return "denied";
    case "blocked":
      return "blocked";
    case "granted":
      if (!f.appActive) return "paused";
      if (f.failed) return "unavailable";
      return f.sent ? "sharing" : "starting";
  }
}

export const SHARING_TEXT = {
  askTitle: "Share your location with the client?",
  askBody:
    "Your client will see where you are on a map, from 2 hours before the visit until it is complete, so they know you are on your way. It only happens while this screen is open, and you can stop at any time.",
  askButton: "Share my location",
  sharingTitle: "Sharing your location with the client",
  sharingBody: "This stops when you leave this screen or the service is complete.",
  startingTitle: "Starting to share your location…",
  stopButton: "Stop sharing",
  pausedTitle: "Location sharing is paused",
  pausedBody: "Sharing only happens while S@H is open on your phone. It starts again when you come back.",
  deniedTitle: "Your client can't see where you are",
  deniedBody: "Location is turned off for S@H. Allow it to let your client see you are on your way.",
  deniedButton: "Allow location",
  blockedBody: "Location is turned off for S@H. You can turn it on in your phone's settings.",
  blockedButton: "Open settings",
  unavailableTitle: "We can't find your position",
  unavailableBody: "Check that location is turned on for your phone. We'll keep trying.",
  retryButton: "Try again",
  stoppedTitle: "You've stopped sharing your location",
  stoppedBody: "Your client can no longer see where you are.",
  startAgainButton: "Start sharing again",
  endedTitle: "Location sharing has ended",
  offlineNote: "You're offline. Your location will be shared when you're back online.",
} as const;
