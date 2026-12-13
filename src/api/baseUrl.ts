import Constants from "expo-constants";

/**
 * The API's root URL, without "/api".
 * 1. EXPO_PUBLIC_API_URL (set in mobile/.env locally, or in the build environment when deployed).
 * 2. In development only: the same computer that runs Metro, port 4000 – so Expo Go on the same Wi-Fi works without setup.
 */
export function getApiRoot(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  if (__DEV__) {
    const host = Constants.expoConfig?.hostUri?.split(":")[0];
    if (host) return `http://${host}:4000`;
  }
  return null;
}
