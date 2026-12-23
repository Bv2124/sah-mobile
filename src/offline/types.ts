// Shared types for the offline service day (phase M4). No react-native imports: everything in src/offline that is
// not a React component or the SQLite/NetInfo binding is plain TypeScript, so it is unit-tested in node.
import type { ChecklistItem, ChecklistPhase } from "@/types/api";

/** The service-day actions that can wait on the phone (docs/SPEC.md §6, "Offline actions"). */
export type OutboxType = "start" | "pre-check" | "post-check" | "hold-request" | "resume" | "complete" | "cancel-request";

export const OUTBOX_TYPES: readonly OutboxType[] = [
  "start",
  "pre-check",
  "post-check",
  "hold-request",
  "resume",
  "complete",
  "cancel-request",
];

/** pending = still to be sent. failed = the API said no (the message is kept); it waits for Retry or Discard. */
export type OutboxStatus = "pending" | "failed";

export interface ChecklistPayload {
  phase: ChecklistPhase;
  items: ChecklistItem[];
  homeConditionNote?: string;
}

/** An action as the screens describe it. The `clientActionId` is added when it is sent or stored. */
export type ActionInput =
  | { type: "start" }
  | { type: "resume" }
  | { type: "complete" }
  | { type: "pre-check"; payload: ChecklistPayload }
  | { type: "post-check"; payload: ChecklistPayload }
  | { type: "hold-request"; payload: { reason: string } }
  | { type: "cancel-request"; payload: { cancelReason: string; note?: string } };

/** What is stored in `outbox.payload_json` (the body without the clientActionId). */
export type OutboxPayload = ChecklistPayload | { reason: string } | { cancelReason: string; note?: string } | Record<string, never>;

export interface OutboxItem {
  id: number;
  clientActionId: string;
  userId: string;
  serviceId: string;
  type: OutboxType;
  payload: OutboxPayload;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  /** When the person did it on this phone (the device clock). Also what the service shows as the time until it syncs. */
  createdAt: string;
  /** When the person last pressed Retry on it, if ever (the "too old" rule counts from then). */
  retriedAt?: string | null;
  /** The API refused the time of the tap (`occurredAt`): the message says why, and "Retry without time" is offered. */
  timeRejected?: boolean;
  /** Send this one without `occurredAt` (the person chose "Retry without time"). */
  skipTime?: boolean;
}

/** The part of an item that is needed to send it. */
export type SendableAction = Pick<OutboxItem, "clientActionId" | "serviceId" | "type" | "payload"> & {
  /** The device time of the tap. Sent to the API on start and complete only (see actionBody.ts). */
  occurredAt?: string;
};

/** Splits an action into what is stored: its type and its body. */
export function toStored(action: ActionInput): { type: OutboxType; payload: OutboxPayload } {
  return "payload" in action ? { type: action.type, payload: action.payload } : { type: action.type, payload: {} };
}

/** Plain words for an action, used in "Waiting to sync" lists. */
export const ACTION_WORDS: Record<OutboxType, string> = {
  start: "Started the service",
  "pre-check": "Saved the pre-work check",
  "post-check": "Saved the post-work check",
  "hold-request": "Asked the client to pause",
  resume: "Resumed the service",
  complete: "Completed the service",
  "cancel-request": "Asked to cancel the service",
};
