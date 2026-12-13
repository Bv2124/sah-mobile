// The app's one live connection to S@H (docs/API.md "Socket.io"). Plain TypeScript, no React: SocketProvider owns one of
// these for as long as someone is signed in, and screens use it through the hooks in ./hooks.ts.
//
// What it takes care of, so no screen has to:
//   • connecting with a valid access token (and a fresh one after the server refused the old one),
//   • coming back after a drop, including when the *server* closed the connection (socket.io does not retry those),
//   • joining the services the open screens need – again after every reconnect, because the server forgets rooms,
//   • telling the server about a new access token, so the connection outlives the 15 minutes of one token,
//   • answering "did it work?": every request waits for the server's acknowledgement, and fails with a plain message.
import { ApiError } from "@/api/errors";
import { RoomRegistry } from "./rooms";
import type { ClientEvent, ConnectionStatus, ServerEvent, ServerEvents, SocketAck, SocketError } from "./types";

/** The few things of a socket.io-client `Socket` this app uses – so tests can use a fake. */
export interface SocketLike {
  readonly connected: boolean;
  /** False after the server refused or closed the connection: socket.io then does NOT try again by itself. */
  readonly active: boolean;
  on(event: string, listener: (...args: never[]) => void): unknown;
  emit(event: string, ...args: unknown[]): unknown;
  connect(): unknown;
  disconnect(): unknown;
  removeAllListeners(): unknown;
}

/** What socket.io calls to get the `auth` of each connection attempt. */
export type AuthCallback = (deliver: (auth: { token: string }) => void) => void;

export interface ConnectionDeps {
  /** Makes the socket. It must not connect yet, and must ask `auth` for the token of every attempt. */
  createSocket: (auth: AuthCallback) => SocketLike;
  /** A token that is good for a while; `force` gets a new one even if the current one looks fine. Null: the session is over. Never throws. */
  getToken: (options: { force: boolean }) => Promise<string | null>;
}

/** Waits between attempts to connect again after a refusal: quick at first, then every 30 seconds. */
export const RECONNECT_DELAYS_MS = [1_000, 2_000, 5_000, 15_000, 30_000] as const;

export const NOT_CONNECTED_MESSAGE = "You're not connected right now. Check your internet connection and try again.";
export const TOO_SLOW_MESSAGE = "That took too long. Please try again.";

const DEFAULT_TIMEOUT_MS = 8_000;

type Handler<E extends ServerEvent> = (payload: ServerEvents[E]) => void;

function toApiError(error: SocketError): ApiError {
  const extra = {
    ...(typeof error.availableFrom === "string" ? { availableFrom: error.availableFrom } : {}),
    ...(typeof error.retryAfterSeconds === "number" ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
  };
  return new ApiError(error.code, error.message, error.fields, undefined, extra);
}

export class RealtimeConnection {
  private socket: SocketLike | null = null;
  private stopped = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private forceRefresh = false;
  private deviceOnline = true;
  private current: ConnectionStatus = "connecting";

  private readonly rooms = new RoomRegistry();
  private readonly handlers = new Map<ServerEvent, Set<(payload: never) => void>>();
  private readonly statusListeners = new Set<(status: ConnectionStatus) => void>();
  private readonly connectedListeners = new Set<() => void>();

  constructor(private readonly deps: ConnectionDeps) {}

  get status(): ConnectionStatus {
    return this.current;
  }

  // ─── Lifecycle ──────────────────────────────────────────────────────────
  /** Opens the connection. Does nothing if it is already open or was stopped. */
  start(): void {
    if (this.socket || this.stopped) return;
    const socket = this.deps.createSocket((deliver) => {
      void this.fetchToken().then((token) => deliver({ token: token ?? "" }));
    });
    this.socket = socket;

    socket.on("connect", () => {
      this.attempt = 0;
      this.clearRetry();
      this.setStatus("connected");
      for (const id of this.rooms.ids()) this.join(id);
      for (const listener of this.connectedListeners) listener();
    });
    socket.on("disconnect", ((reason: string) => {
      this.setStatus(this.deviceOnline ? "connecting" : "offline");
      // "io server disconnect": the server closed it (for example the token ran out). socket.io does not retry those.
      if (reason === "io server disconnect") this.scheduleReconnect(0);
    }) as (...args: never[]) => void);
    socket.on("connect_error", ((error: { data?: { code?: string } }) => {
      this.setStatus(this.deviceOnline ? "connecting" : "offline");
      if (error?.data?.code === "UNAUTHENTICATED") this.forceRefresh = true;
      // A connection the server refused is not retried by socket.io; one that never got through is, by itself.
      if (!socket.active) this.scheduleReconnect();
    }) as (...args: never[]) => void);
    for (const event of ["chat:new", "location:changed", "service:updated", "notification:new"] as const) {
      socket.on(event, ((payload: never) => this.dispatch(event, payload)) as (...args: never[]) => void);
    }
    socket.connect();
  }

  /** Closes the connection for good (signing out). */
  stop(): void {
    this.stopped = true;
    this.clearRetry();
    this.rooms.clear();
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.setStatus("offline");
  }

  /** The phone's own connection came or went (from NetInfo). Coming back connects again straight away. */
  setDeviceOnline(online: boolean): void {
    this.deviceOnline = online;
    if (!online) {
      if (this.current !== "connected") this.setStatus("offline");
      return;
    }
    if (this.current === "offline") this.setStatus("connecting");
    this.reconnectNow();
  }

  /** The app came to the front, or the network is back: if not connected, try now instead of waiting for the next retry. */
  reconnectNow(): void {
    if (this.stopped || !this.socket || this.socket.connected) return;
    this.clearRetry();
    this.socket.connect();
  }

  /** The access token was replaced: the server is told, so it doesn't close the connection when the old one runs out. */
  accessTokenChanged(token: string | null): void {
    const socket = this.socket;
    if (!token || !socket?.connected) return;
    this.request<{ reconnect: boolean }>("auth:refresh", { token })
      .then((result) => {
        // The person's role changed since they connected: start over, so the new role's rooms and rights apply.
        if (result.reconnect && this.socket === socket) {
          socket.disconnect();
          socket.connect();
        }
      })
      .catch(() => {
        // The old token keeps working until it runs out; then the server closes the connection and we reconnect.
      });
  }

  // ─── Using it ───────────────────────────────────────────────────────────
  /** Sends an event and waits for the server's answer. Rejects with an ApiError in plain words. */
  request<T extends object = object>(event: ClientEvent, payload: unknown, timeoutMs: number = DEFAULT_TIMEOUT_MS): Promise<T> {
    const socket = this.socket;
    if (!socket?.connected) return Promise.reject(new ApiError("NETWORK", NOT_CONNECTED_MESSAGE));
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new ApiError("NETWORK", TOO_SLOW_MESSAGE)), timeoutMs);
      socket.emit(event, payload, (ack: SocketAck<T>) => {
        clearTimeout(timer);
        if (ack.ok) resolve(ack);
        else reject(toApiError(ack.error));
      });
    });
  }

  /**
   * A screen needs this service's live updates (chat, position). Joins its room now, and again after every reconnect.
   * Returns the function that gives it up; call it when the screen closes.
   */
  joinService(serviceId: string): () => void {
    if (this.rooms.acquire(serviceId) && this.socket?.connected) this.join(serviceId);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (this.rooms.release(serviceId) && this.socket?.connected) {
        this.request("service:leave", { serviceId }).catch(() => undefined);
      }
    };
  }

  subscribe<E extends ServerEvent>(event: E, handler: Handler<E>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as (payload: never) => void);
    return () => set.delete(handler as (payload: never) => void);
  }

  onStatus(listener: (status: ConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  /** Called every time the connection is (re)established – the moment to fetch what was missed while away. */
  onConnected(listener: () => void): () => void {
    this.connectedListeners.add(listener);
    return () => this.connectedListeners.delete(listener);
  }

  // ─── Inside ─────────────────────────────────────────────────────────────
  private join(serviceId: string): void {
    // If the service is no longer visible the server says NOT_FOUND; there is nothing more to do about it here.
    this.request("service:join", { serviceId }).catch(() => undefined);
  }

  private async fetchToken(): Promise<string | null> {
    const force = this.forceRefresh;
    this.forceRefresh = false;
    return this.deps.getToken({ force });
  }

  private scheduleReconnect(delayMs?: number): void {
    if (this.stopped || this.retryTimer) return;
    const wait = delayMs ?? RECONNECT_DELAYS_MS[Math.min(this.attempt, RECONNECT_DELAYS_MS.length - 1)]!;
    this.attempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.stopped && this.socket && !this.socket.connected) this.socket.connect();
    }, wait);
  }

  private clearRetry(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private setStatus(status: ConnectionStatus): void {
    if (status === this.current) return;
    this.current = status;
    for (const listener of this.statusListeners) listener(status);
  }

  private dispatch<E extends ServerEvent>(event: E, payload: ServerEvents[E]): void {
    for (const handler of this.handlers.get(event) ?? []) {
      try {
        (handler as (p: ServerEvents[E]) => void)(payload);
      } catch {
        // One screen's mistake must not stop the others from hearing the event.
      }
    }
  }
}
