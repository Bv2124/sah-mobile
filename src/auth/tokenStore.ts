// Refresh token in expo-secure-store; access token in memory only (mobile/CLAUDE.md). Never log tokens.
import * as SecureStore from "expo-secure-store";
import type { User } from "@/types/api";

const REFRESH_KEY = "sah.refreshToken";
// Who was signed in, so a technician or trainee can open the app with no signal (see AuthProvider). Not a secret, but it
// lives next to the refresh token and goes with it: no saved session, no saved person.
const USER_KEY = "sah.lastUser";

let accessToken: string | null = null;

// Parts of the app that keep a connection open (the live socket) need to know when the access token is replaced.
type TokenListener = (token: string | null) => void;
const listeners = new Set<TokenListener>();
function setAccess(token: string | null) {
  accessToken = token;
  for (const listener of listeners) listener(token);
}

export const tokenStore = {
  getAccessToken: (): string | null => accessToken,
  setAccessToken(token: string | null) {
    setAccess(token);
  },
  /** Called whenever the access token is replaced (a refresh, a sign-in) or removed (sign-out). Returns a function that stops listening. */
  onAccessTokenChange(listener: TokenListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getRefreshToken: (): Promise<string | null> => SecureStore.getItemAsync(REFRESH_KEY),
  async setTokens(tokens: { accessToken: string; refreshToken: string }) {
    setAccess(tokens.accessToken);
    await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken);
  },
  async getSavedUser(): Promise<User | null> {
    try {
      const text = await SecureStore.getItemAsync(USER_KEY);
      return text ? (JSON.parse(text) as User) : null;
    } catch {
      return null;
    }
  },
  async setSavedUser(user: User | null): Promise<void> {
    try {
      if (user) await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
      else await SecureStore.deleteItemAsync(USER_KEY);
    } catch {
      // Not being able to remember who it was only means no offline start next time.
    }
  },
  async clear() {
    setAccess(null);
    await Promise.all([SecureStore.deleteItemAsync(REFRESH_KEY), SecureStore.deleteItemAsync(USER_KEY).catch(() => undefined)]);
  },
};
