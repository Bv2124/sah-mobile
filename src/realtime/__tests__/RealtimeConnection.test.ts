import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import {
  NOT_CONNECTED_MESSAGE,
  RECONNECT_DELAYS_MS,
  RealtimeConnection,
  TOO_SLOW_MESSAGE,
  type AuthCallback,
  type SocketLike,
} from "../RealtimeConnection";
import type { ConnectionStatus } from "../types";

type Listener = (...args: unknown[]) => void;
type Ack = (response: unknown) => void;

/** A socket that does what the test says: nothing happens until `accept`, `drop` or `refuse` is called. */
class FakeSocket implements SocketLike {
  connected = false;
  active = true;
  connectCalls = 0;
  disconnectCalls = 0;
  readonly sent: { event: string; payload: unknown; ack: Ack | undefined }[] = [];
  private readonly listeners = new Map<string, Listener[]>();

  on(event: string, listener: (...args: never[]) => void): void {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener as Listener]);
  }
  emit(event: string, ...args: unknown[]): void {
    this.sent.push({ event, payload: args[0], ack: args[1] as Ack | undefined });
  }
  connect(): void {
    this.connectCalls += 1;
    this.active = true;
  }
  disconnect(): void {
    this.disconnectCalls += 1;
    this.connected = false;
    this.active = false;
  }
  removeAllListeners(): void {
    this.listeners.clear();
  }

  // What the network and the server do:
  private fire(event: string, ...args: unknown[]): void {
    for (const listener of this.listeners.get(event) ?? []) listener(...args);
  }
  accept(): void {
    this.connected = true;
    this.fire("connect");
  }
  drop(reason: string): void {
    this.connected = false;
    this.fire("disconnect", reason);
  }
  /** The server refused (a middleware said no): socket.io does not retry these by itself. */
  refuse(code: string | undefined): void {
    this.active = false;
    this.fire("connect_error", { data: code ? { code } : undefined });
  }
  /** The attempt never got through (no network): socket.io keeps retrying by itself. */
  fail(): void {
    this.active = true;
    this.fire("connect_error", {});
  }
  push(event: string, payload: unknown): void {
    this.fire(event, payload);
  }
  eventsSent = (name: string) => this.sent.filter((s) => s.event === name);
}

interface Setup {
  conn: RealtimeConnection;
  socket: FakeSocket;
  auth: () => AuthCallback;
  getToken: ReturnType<typeof vi.fn<(options: { force: boolean }) => Promise<string | null>>>;
  statuses: ConnectionStatus[];
}

function setup(): Setup {
  const socket = new FakeSocket();
  let auth: AuthCallback | null = null;
  const getToken = vi.fn<(options: { force: boolean }) => Promise<string | null>>(async () => "token-1");
  const conn = new RealtimeConnection({
    createSocket: (a) => {
      auth = a;
      return socket;
    },
    getToken,
  });
  const statuses: ConnectionStatus[] = [];
  conn.onStatus((s) => statuses.push(s));
  conn.start();
  return { conn, socket, auth: () => auth!, getToken, statuses };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("connecting", () => {
  it("connects when started, and is connected once the server accepts", () => {
    const { conn, socket, statuses } = setup();
    expect(socket.connectCalls).toBe(1);
    expect(conn.status).toBe("connecting");
    socket.accept();
    expect(conn.status).toBe("connected");
    expect(statuses).toEqual(["connected"]);
  });

  it("asks for a token on every attempt, and forces a new one only after the server refused the last", async () => {
    const { socket, auth, getToken } = setup();
    const delivered: unknown[] = [];
    auth()((data) => delivered.push(data));
    await vi.advanceTimersByTimeAsync(0);
    expect(delivered).toEqual([{ token: "token-1" }]);
    expect(getToken).toHaveBeenLastCalledWith({ force: false });

    socket.refuse("UNAUTHENTICATED");
    auth()((data) => delivered.push(data));
    await vi.advanceTimersByTimeAsync(0);
    expect(getToken).toHaveBeenLastCalledWith({ force: true });

    auth()((data) => delivered.push(data));
    await vi.advanceTimersByTimeAsync(0);
    expect(getToken).toHaveBeenLastCalledWith({ force: false });
  });

  it("connects without a token (an empty one) when the session is over, so the server refuses and nothing crashes", async () => {
    const { auth, getToken } = setup();
    getToken.mockResolvedValueOnce(null);
    const delivered: unknown[] = [];
    auth()((data) => delivered.push(data));
    await vi.advanceTimersByTimeAsync(0);
    expect(delivered).toEqual([{ token: "" }]);
  });
});

describe("coming back", () => {
  it("tries again after the server refuses, waiting longer each time, and starts over once connected", () => {
    const { socket } = setup();
    expect(socket.connectCalls).toBe(1);
    const waits = [...RECONNECT_DELAYS_MS, RECONNECT_DELAYS_MS.at(-1)!];
    let expected = 1;
    for (const wait of waits) {
      socket.refuse("UNAUTHENTICATED");
      vi.advanceTimersByTime(wait - 1);
      expect(socket.connectCalls).toBe(expected);
      vi.advanceTimersByTime(1);
      expected += 1;
      expect(socket.connectCalls).toBe(expected);
    }
    socket.accept();
    socket.drop("transport close");
    socket.refuse(undefined);
    vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
    expect(socket.connectCalls).toBe(expected + 1);
  });

  it("does not stack retries when several errors come in a row", () => {
    const { socket } = setup();
    socket.refuse("UNAUTHENTICATED");
    socket.refuse("UNAUTHENTICATED");
    socket.refuse("UNAUTHENTICATED");
    vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
    expect(socket.connectCalls).toBe(2);
  });

  it("does not retry by itself when socket.io is already retrying (the connection never got through)", () => {
    const { socket } = setup();
    socket.fail();
    socket.fail();
    vi.advanceTimersByTime(60_000);
    expect(socket.connectCalls).toBe(1);
  });

  it("reconnects at once when the server itself closed the connection (socket.io would not)", () => {
    const { conn, socket } = setup();
    socket.accept();
    socket.drop("io server disconnect");
    expect(conn.status).toBe("connecting");
    vi.advanceTimersByTime(0);
    expect(socket.connectCalls).toBe(2);
  });

  it("leaves an ordinary drop to socket.io", () => {
    const { socket } = setup();
    socket.accept();
    socket.drop("transport close");
    vi.advanceTimersByTime(60_000);
    expect(socket.connectCalls).toBe(1);
  });

  it("tells the app each time it is (re)connected, so it can fetch what it missed", () => {
    const { conn, socket } = setup();
    const connected = vi.fn();
    conn.onConnected(connected);
    socket.accept();
    socket.drop("transport close");
    socket.accept();
    expect(connected).toHaveBeenCalledTimes(2);
  });

  it("follows the phone's own connection: offline while it is gone, and straight back when it returns", () => {
    const { conn, socket } = setup();
    socket.accept();
    socket.drop("transport close");
    conn.setDeviceOnline(false);
    expect(conn.status).toBe("offline");
    conn.setDeviceOnline(true);
    expect(conn.status).toBe("connecting");
    expect(socket.connectCalls).toBe(2);
  });

  it("reconnectNow does nothing while connected", () => {
    const { conn, socket } = setup();
    socket.accept();
    conn.reconnectNow();
    expect(socket.connectCalls).toBe(1);
  });
});

describe("rooms", () => {
  it("joins a service at once when connected, and once only however many screens ask", () => {
    const { conn, socket } = setup();
    socket.accept();
    const leaveChat = conn.joinService("svc1");
    const leaveService = conn.joinService("svc1");
    expect(socket.eventsSent("service:join")).toHaveLength(1);
    expect(socket.eventsSent("service:join")[0]?.payload).toEqual({ serviceId: "svc1" });

    leaveChat();
    expect(socket.eventsSent("service:leave")).toHaveLength(0);
    leaveService();
    expect(socket.eventsSent("service:leave")).toHaveLength(1);
    leaveService(); // calling it again changes nothing
    expect(socket.eventsSent("service:leave")).toHaveLength(1);
  });

  it("joins when the connection comes up if the screen opened before it did", () => {
    const { conn, socket } = setup();
    conn.joinService("svc1");
    expect(socket.eventsSent("service:join")).toHaveLength(0);
    socket.accept();
    expect(socket.eventsSent("service:join")).toHaveLength(1);
  });

  it("joins every open service again after a reconnect (the server forgets rooms), but not ones that were closed", () => {
    const { conn, socket } = setup();
    socket.accept();
    conn.joinService("svc1");
    const leave2 = conn.joinService("svc2");
    leave2();
    socket.drop("transport close");
    socket.sent.length = 0;
    socket.accept();
    expect(socket.eventsSent("service:join").map((s) => s.payload)).toEqual([{ serviceId: "svc1" }]);
  });
});

describe("request", () => {
  it("fails in plain words when not connected", async () => {
    const { conn } = setup();
    await expect(conn.request("chat:send", {})).rejects.toMatchObject({ code: "NETWORK", message: NOT_CONNECTED_MESSAGE });
  });

  it("resolves with the server's answer", async () => {
    const { conn, socket } = setup();
    socket.accept();
    const result = conn.request<{ message: { id: string } }>("chat:send", { body: "hi" });
    expect(socket.eventsSent("chat:send")[0]?.payload).toEqual({ body: "hi" });
    socket.sent[0]!.ack!({ ok: true, message: { id: "m1" } });
    await expect(result).resolves.toMatchObject({ message: { id: "m1" } });
  });

  it("rejects with the server's error as an ApiError: code, message, fields and the extra values", async () => {
    const { conn, socket } = setup();
    socket.accept();
    const result = conn.request("location:update", {});
    socket.sent[0]!.ack!({
      ok: false,
      error: { code: "LOCATION_WINDOW_CLOSED", message: "Live location isn't available yet.", availableFrom: "2026-12-09T02:30:00.000Z" },
    });
    const error = await result.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "LOCATION_WINDOW_CLOSED", message: "Live location isn't available yet.", extra: { availableFrom: "2026-12-09T02:30:00.000Z" } });

    const limited = conn.request("chat:send", {});
    socket.sent[1]!.ack!({ ok: false, error: { code: "RATE_LIMITED", message: "Too quickly.", retryAfterSeconds: 12, fields: { body: "x" } } });
    await expect(limited).rejects.toMatchObject({ code: "RATE_LIMITED", fields: { body: "x" }, extra: { retryAfterSeconds: 12 } });
  });

  it("gives up with a plain message when the server does not answer in time, and ignores a late answer", async () => {
    const { conn, socket } = setup();
    socket.accept();
    const result = conn.request("chat:send", {}, 5_000);
    const settled = result.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(settled).resolves.toMatchObject({ code: "NETWORK", message: TOO_SLOW_MESSAGE });
    expect(() => socket.sent[0]!.ack!({ ok: true })).not.toThrow();
  });
});

describe("keeping the connection signed in", () => {
  it("tells the server about a new access token", () => {
    const { conn, socket } = setup();
    socket.accept();
    conn.accessTokenChanged("token-2");
    expect(socket.eventsSent("auth:refresh")[0]?.payload).toEqual({ token: "token-2" });
  });

  it("does nothing when there is no token (signing out) or no connection", () => {
    const { conn, socket } = setup();
    conn.accessTokenChanged("token-2");
    socket.accept();
    conn.accessTokenChanged(null);
    expect(socket.eventsSent("auth:refresh")).toHaveLength(0);
  });

  it("starts the connection over when the server says the person's role changed", async () => {
    const { conn, socket } = setup();
    socket.accept();
    conn.accessTokenChanged("token-2");
    socket.sent[0]!.ack!({ ok: true, reconnect: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(socket.disconnectCalls).toBe(1);
    expect(socket.connectCalls).toBe(2);
  });

  it("leaves the connection alone when no reconnect is needed, or when the server refuses the token", async () => {
    const { conn, socket } = setup();
    socket.accept();
    conn.accessTokenChanged("token-2");
    socket.sent[0]!.ack!({ ok: true, reconnect: false });
    conn.accessTokenChanged("token-3");
    socket.sent[1]!.ack!({ ok: false, error: { code: "UNAUTHENTICATED", message: "Please sign in again." } });
    await vi.advanceTimersByTimeAsync(0);
    expect(socket.disconnectCalls).toBe(0);
    expect(socket.connectCalls).toBe(1);
  });
});

describe("what the server pushes", () => {
  it("is handed to everyone who subscribed, until they unsubscribe", () => {
    const { conn, socket } = setup();
    const a = vi.fn();
    const b = vi.fn();
    const stopA = conn.subscribe("service:updated", a);
    conn.subscribe("service:updated", b);
    socket.push("service:updated", { serviceId: "s1", status: "ASSIGNED" });
    stopA();
    socket.push("service:updated", { serviceId: "s1", status: "IN_PROGRESS" });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenLastCalledWith({ serviceId: "s1", status: "IN_PROGRESS" });
  });

  it("does not let one listener's mistake stop the others hearing it", () => {
    const { conn, socket } = setup();
    const heard = vi.fn();
    conn.subscribe("chat:new", () => {
      throw new Error("a screen broke");
    });
    conn.subscribe("chat:new", heard);
    socket.push("chat:new", { id: "m1" });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("keeps subscriptions across a reconnect, because they belong to the connection object, not the socket", () => {
    const { conn, socket } = setup();
    const heard = vi.fn();
    conn.subscribe("location:changed", heard);
    socket.accept();
    socket.drop("transport close");
    socket.accept();
    socket.push("location:changed", { serviceId: "s1" });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("stopping", () => {
  it("closes the connection, forgets the rooms and never connects again", () => {
    const { conn, socket } = setup();
    socket.accept();
    conn.joinService("svc1");
    conn.stop();
    expect(socket.disconnectCalls).toBe(1);
    expect(conn.status).toBe("offline");
    conn.reconnectNow();
    conn.start();
    vi.advanceTimersByTime(60_000);
    expect(socket.connectCalls).toBe(1);
  });

  it("cancels a retry that was waiting", () => {
    const { conn, socket } = setup();
    socket.refuse("UNAUTHENTICATED");
    conn.stop();
    vi.advanceTimersByTime(60_000);
    expect(socket.connectCalls).toBe(1);
  });
});
