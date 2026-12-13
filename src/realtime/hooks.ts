// What screens use from the live connection. They never see the socket itself.
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useRealtime } from "./SocketProvider";
import type { ConnectionStatus, ServerEvent, ServerEvents } from "./types";

/** "connected", "connecting" (trying to get through) or "offline" (the phone has no connection). */
export function useConnectionStatus(): ConnectionStatus {
  const { connection } = useRealtime();
  const subscribe = useCallback((onChange: () => void) => connection?.onStatus(onChange) ?? (() => undefined), [connection]);
  return useSyncExternalStore(
    subscribe,
    () => connection?.status ?? "offline",
    () => "offline",
  );
}

/** True while the live connection is up – screens poll less often then, because changes arrive on their own. */
export const useIsLive = (): boolean => useConnectionStatus() === "connected";

/** Runs `handler` for each `event` the server pushes, for as long as the screen is open. The latest `handler` is always the one called. */
export function useSocketEvent<E extends ServerEvent>(event: E, handler: (payload: ServerEvents[E]) => void): void {
  const { connection } = useRealtime();
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  }, [handler]);
  useEffect(() => {
    if (!connection) return;
    return connection.subscribe(event, (payload) => latest.current(payload));
  }, [connection, event]);
}

/**
 * Keeps the service's room joined while the screen is open (chat messages and the technician's position arrive through
 * it), including after reconnecting. Pass an empty id to join nothing.
 */
export function useServiceRoom(serviceId: string): void {
  const { connection } = useRealtime();
  useEffect(() => {
    if (!connection || serviceId.length === 0) return;
    return connection.joinService(serviceId);
  }, [connection, serviceId]);
}

/** Runs `onConnected` each time the live connection is (re)established. */
export function useOnConnected(onConnected: () => void): void {
  const { connection } = useRealtime();
  const latest = useRef(onConnected);
  useEffect(() => {
    latest.current = onConnected;
  }, [onConnected]);
  useEffect(() => {
    if (!connection) return;
    return connection.onConnected(() => latest.current());
  }, [connection]);
}
