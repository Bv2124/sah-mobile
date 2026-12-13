import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppState } from "react-native";
import { getApiRoot } from "@/api/baseUrl";
import { useAuth } from "@/auth/AuthProvider";
import { tokenStore } from "@/auth/tokenStore";
import { watchConnection } from "@/offline/network";
import { RealtimeConnection } from "./RealtimeConnection";
import { createSocketFactory, getSocketToken } from "./socket";

/** Holds the current connection outside React, so opening and closing it never has to set React state from an effect. */
function createConnectionStore() {
  let current: RealtimeConnection | null = null;
  const listeners = new Set<() => void>();
  return {
    get: (): RealtimeConnection | null => current,
    set(next: RealtimeConnection | null): void {
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
type ConnectionStore = ReturnType<typeof createConnectionStore>;

const RealtimeContext = createContext<ConnectionStore | null>(null);

/**
 * One live connection for as long as someone is signed in: opened after sign-in, closed on sign-out, kept alive across
 * token refreshes, and re-opened after drops (RealtimeConnection). It also turns "service:updated" into a refresh of that
 * service and of the lists – the event carries no details, so what the screens show always comes from the API.
 */
export function SocketProvider({ children }: { children: ReactNode }) {
  const { status: authStatus, user } = useAuth();
  const queryClient = useQueryClient();
  const [store] = useState(createConnectionStore);
  const userId = authStatus === "signedIn" ? (user?.id ?? null) : null;

  useEffect(() => {
    if (userId === null) return;
    const root = getApiRoot();
    if (!root) return;

    const connection = new RealtimeConnection({ createSocket: createSocketFactory(root), getToken: getSocketToken });
    // A service changing can change what was paid or is owed (paid, completed -> payout), so the money lists refresh too.
    const refreshMoney = () => {
      void queryClient.invalidateQueries({ queryKey: ["payments"] });
      void queryClient.invalidateQueries({ queryKey: ["payouts"] });
    };
    const refreshService = (serviceId: string) => {
      void queryClient.invalidateQueries({ queryKey: ["service", serviceId] });
      void queryClient.invalidateQueries({ queryKey: ["services"] });
      refreshMoney();
    };
    const stops = [
      connection.subscribe("service:updated", ({ serviceId }) => refreshService(serviceId)),
      // After being away (or on first connecting) fetch what changed meanwhile: pushes sent while disconnected are not replayed.
      connection.onConnected(() => {
        void queryClient.invalidateQueries({ queryKey: ["service"] });
        void queryClient.invalidateQueries({ queryKey: ["services"] });
        refreshMoney();
      }),
      tokenStore.onAccessTokenChange((token) => connection.accessTokenChanged(token)),
      watchConnection((online) => connection.setDeviceOnline(online)),
    ];
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") connection.reconnectNow();
    });

    connection.start();
    store.set(connection);
    return () => {
      store.set(null);
      for (const stop of stops) stop();
      appState.remove();
      connection.stop();
    };
  }, [userId, queryClient, store]);

  return <RealtimeContext.Provider value={store}>{children}</RealtimeContext.Provider>;
}

const noStore: ConnectionStore = { get: () => null, set: () => undefined, subscribe: () => () => undefined };

/** The live connection, or null when nobody is signed in (and in tests, outside the provider). Screens usually use the hooks in ./hooks instead. */
export function useRealtime(): { connection: RealtimeConnection | null } {
  const store = useContext(RealtimeContext) ?? noStore;
  const connection = useSyncExternalStore(store.subscribe, store.get, store.get);
  return { connection };
}
