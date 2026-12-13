import { isFresh } from "@/auth/tokenExpiry";
import { tokenStore } from "@/auth/tokenStore";
import type { ApiErrorBody, AuthResult } from "@/types/api";
import { getApiRoot } from "./baseUrl";
import { ApiError, NETWORK_MESSAGE } from "./errors";

const TIMEOUT_MS = 15_000;

type Listener = () => void;
const sessionEndedListeners = new Set<Listener>();

/** Called when the session can no longer be refreshed (the app should show the sign-in screen). */
export function onSessionEnded(listener: Listener): () => void {
  sessionEndedListeners.add(listener);
  return () => sessionEndedListeners.delete(listener);
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Send the access token (default true). Sign-in, sign-up and refresh pass false. */
  auth?: boolean;
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const root = getApiRoot();
  if (!root) {
    throw new ApiError(
      "NETWORK",
      __DEV__ ? "The app isn't connected to S@H yet. Set EXPO_PUBLIC_API_URL and restart." : "Can't reach S@H right now. Please try again later.",
    );
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const token = options.auth === false ? null : tokenStore.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return await fetch(`${root}/api${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    // Offline, server unreachable or timed out
    throw new ApiError("NETWORK", NETWORK_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function toApiError(response: Response, body: unknown): ApiError {
  const error = (body as Partial<ApiErrorBody> | null)?.error;
  if (error?.code && error.message) {
    const extra = {
      ...(typeof error.availableFrom === "string" ? { availableFrom: error.availableFrom } : {}),
      ...(typeof error.retryAfterSeconds === "number" ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
    };
    return new ApiError(error.code, error.message, error.fields, response.status, extra);
  }
  return new ApiError("SERVER_ERROR", "Something went wrong on our side. Please try again.", undefined, response.status);
}

// One refresh at a time: parallel requests that all get a 401 share the same attempt.
let refreshing: Promise<boolean> | null = null;

/** Exchanges the stored refresh token for new tokens. Returns false if the session is over. Throws on network errors. */
export async function refreshSession(): Promise<AuthResult | null> {
  const refreshToken = await tokenStore.getRefreshToken();
  if (!refreshToken) return null;
  const response = await send("/auth/refresh", { method: "POST", body: { refreshToken }, auth: false });
  const body = await readJson(response);
  if (!response.ok) {
    // Server trouble or "too many attempts": the refresh token may still be good, so keep it and let the caller retry.
    if (response.status >= 500 || response.status === 429) throw toApiError(response, body);
    return null; // other 4xx: the refresh token is no longer valid
  }
  const result = body as AuthResult;
  await tokenStore.setTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken });
  return result;
}

async function refreshOnce(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const result = await refreshSession();
      if (!result) {
        await tokenStore.clear();
        sessionEndedListeners.forEach((l) => l());
        return false;
      }
      return true;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/**
 * An access token that is good for at least another minute, for the live connection (which, unlike a request, has no 401
 * to react to). Refreshes the session first when the current token is missing or about to run out. `force` refreshes
 * even if the token looks fine – used when the server has just refused it. Returns null if the session is over (the app
 * then goes back to sign-in). Throws on a network error, so the caller can try again later.
 */
export async function getValidAccessToken(options: { force?: boolean } = {}): Promise<string | null> {
  const current = tokenStore.getAccessToken();
  if (!options.force && isFresh(current, Date.now())) return current;
  return (await refreshOnce()) ? tokenStore.getAccessToken() : null;
}

/** JSON request to the API. On 401 it refreshes the session once and retries once. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response = await send(path, options);
  let body = await readJson(response);

  if (response.status === 401 && options.auth !== false) {
    const code = (body as Partial<ApiErrorBody> | null)?.error?.code;
    if (code === "UNAUTHENTICATED" && (await refreshOnce())) {
      response = await send(path, options);
      body = await readJson(response);
    }
  }

  if (!response.ok) throw toApiError(response, body);
  return body as T;
}
