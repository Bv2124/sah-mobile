// The socket contract as the app sees it – docs/API.md "Socket.io (M6)" is the source of truth; keep the two in step.
import type { AppNotification, ChatMessage, LocationPoint, ServiceStatus } from "@/types/api";

/** Events the app sends. Every one is answered with a SocketAck. */
export type ClientEvent = "service:join" | "service:leave" | "chat:send" | "location:update" | "auth:refresh";

/** Events the server pushes. */
export interface ServerEvents {
  "chat:new": ChatMessage;
  "location:changed": LocationChangedPayload;
  "service:updated": ServiceUpdatedPayload;
  /** A new notification for the signed-in person (M7): the same object GET /notifications returns. */
  "notification:new": AppNotification;
}
export type ServerEvent = keyof ServerEvents;

/** "Fetch this service again": the event carries no details, so nothing in it can disagree with the API. */
export interface ServiceUpdatedPayload {
  serviceId: string;
  status: ServiceStatus;
}

export interface LocationChangedPayload extends LocationPoint {
  serviceId: string;
}

/** The error inside an acknowledgement – the same shape as the REST `error`. */
export interface SocketError {
  code: string;
  message: string;
  fields?: Record<string, string>;
  /** LOCATION_WINDOW_CLOSED: when the window opens. */
  availableFrom?: string;
  /** RATE_LIMITED: how long to wait. */
  retryAfterSeconds?: number;
}

/** `{ ok: true, …result }` or `{ ok: false, error }`. */
export type SocketAck<T extends object = object> = ({ ok: true } & T) | { ok: false; error: SocketError };

/** What the person should see about the connection. */
export type ConnectionStatus = "connecting" | "connected" | "offline";

/** What `chat:send` answers with. */
export interface ChatSendResult {
  message: ChatMessage;
}

/** What `location:update` answers with. */
export interface LocationUpdateResult {
  location: LocationPoint;
}
