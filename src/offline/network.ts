// Whether the phone has a connection, from NetInfo. "Online" means connected and not known to be cut off from the internet.
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { useSyncExternalStore } from "react";
import { createStore } from "./store";

const onlineStore = createStore(true);

const toOnline = (state: NetInfoState) => state.isConnected !== false && state.isInternetReachable !== false;

// One NetInfo listener for the whole app keeps the value current; everything else subscribes to the value.
let listening = false;
function ensureListening(): void {
  if (listening) return;
  listening = true;
  NetInfo.addEventListener((state) => onlineStore.set(toOnline(state)));
}

export const isOnline = (): boolean => onlineStore.getSnapshot();

/** Re-reads the connection now. Resolves with whether the phone is online. */
export async function refreshConnection(): Promise<boolean> {
  ensureListening();
  try {
    onlineStore.set(toOnline(await NetInfo.fetch()));
  } catch {
    // keep what we knew
  }
  return isOnline();
}

/** Starts watching. `onChange` is called with the new state each time it changes. Returns the function that stops it. */
export function watchConnection(onChange: (online: boolean) => void): () => void {
  void refreshConnection();
  let last = onlineStore.getSnapshot();
  return onlineStore.subscribe(() => {
    const next = onlineStore.getSnapshot();
    if (next === last) return;
    last = next;
    onChange(next);
  });
}

/** For screens: true while the phone has a connection. */
export function useIsOnline(): boolean {
  ensureListening();
  return useSyncExternalStore(onlineStore.subscribe, onlineStore.getSnapshot, () => true);
}
