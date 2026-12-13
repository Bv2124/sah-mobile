// The only file that touches socket.io-client. Everything else uses RealtimeConnection (./RealtimeConnection.ts), which
// takes the socket as a parameter – so the connection logic is tested without a network and this is the one thing to
// change if the transport ever does.
import { io } from "socket.io-client";
import { getValidAccessToken } from "@/api/client";
import { tokenStore } from "@/auth/tokenStore";
import type { AuthCallback, SocketLike } from "./RealtimeConnection";

/**
 * Makes the socket for the API at `root`. websocket only: no HTTP long-polling fallback, which would need sticky
 * sessions on the server and is not needed on phones. socket.io's own retry handles ordinary drops (1 s, growing to 15 s);
 * RealtimeConnection handles the cases it doesn't (refused or closed by the server).
 */
export const createSocketFactory =
  (root: string) =>
  (auth: AuthCallback): SocketLike =>
    io(root, {
      transports: ["websocket"],
      autoConnect: false,
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000,
      timeout: 10_000,
      auth,
    });

/**
 * The token for the next connection attempt: a fresh one when the current one is about to run out. If S@H can't be reached
 * to refresh it, the current one is tried anyway – it may still be good, and if not the server refuses it and we retry.
 */
export async function getSocketToken(options: { force: boolean }): Promise<string | null> {
  try {
    return await getValidAccessToken(options);
  } catch {
    return tokenStore.getAccessToken();
  }
}
