import Constants from "expo-constants";

/** What a developer sees when the API address is unusable in a release build (Metro/logcat, never on a person's screen). */
export const API_URL_REQUIRED_MESSAGE =
  "EXPO_PUBLIC_API_URL is missing, not https, or still the CHANGE-ME placeholder. Release builds need the deployed API's https address: set it in the eas.json profile's env (or `eas env:create`) and build again.";

/** What a person sees instead (mobile/CLAUDE.md: plain words, no jargon). */
export const API_UNREACHABLE_MESSAGE = "Can't reach S@H right now. Please try again later.";

export interface ApiRootInput {
  /** The value of EXPO_PUBLIC_API_URL, if any. */
  env: string | undefined;
  /** True while running under Metro (Expo Go or a development build). Release builds are false. */
  dev: boolean;
  /** Metro's host (hostUri) in development, e.g. "192.168.1.10:8081". */
  hostUri?: string | undefined;
}

export type ApiRootResult = { root: string } | { root: null; problem: "missing" | "insecure" };

/**
 * Works out the API's root URL (without "/api"). Pure, so it can be tested.
 *  - Development: EXPO_PUBLIC_API_URL as written, or the computer that runs Metro on port 4000 (Expo Go on the same Wi-Fi
 *    works without set-up).
 *  - Release builds: EXPO_PUBLIC_API_URL only, and only if it is https and not the placeholder from eas.json. A plain
 *    http address would send passwords and tokens in the clear, and Android refuses it anyway.
 * A trailing "/" or "/api" is dropped, because the client adds "/api" itself.
 */
export function resolveApiRoot({ env, dev, hostUri }: ApiRootInput): ApiRootResult {
  const trimmed = env?.trim();
  if (trimmed) {
    const root = trimmed.replace(/\/+$/, "").replace(/\/api$/i, "");
    if (dev) return { root };
    return /^https:\/\//i.test(root) && !/change-me/i.test(root) ? { root } : { root: null, problem: "insecure" };
  }
  if (dev) {
    const host = hostUri?.split(":")[0];
    if (host) return { root: `http://${host}:4000` };
  }
  return { root: null, problem: "missing" };
}

// Tests run in plain node, where __DEV__ isn't defined: treat that like development.
const isDev = (): boolean => typeof __DEV__ === "undefined" || __DEV__;

/** The API's root URL, or null when there is no usable one (see resolveApiRoot). */
export function getApiRoot(): string | null {
  return resolveApiRoot({
    // Metro only replaces this exact expression, so it must not be moved into a variable or a helper.
    env: process.env.EXPO_PUBLIC_API_URL,
    dev: isDev(),
    hostUri: Constants.expoConfig?.hostUri,
  }).root;
}
