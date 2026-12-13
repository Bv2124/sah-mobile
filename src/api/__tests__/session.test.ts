// Session handling in api/client.ts and api/auth.ts: rate-limited refresh and sign-out after the access token expired.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { logoutCurrentSession } from "@/api/auth";
import { onSessionEnded, request } from "@/api/client";
import { tokenStore } from "@/auth/tokenStore";

// vi.mock calls are hoisted above the imports by vitest.

const secure = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => secure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void secure.set(k, v),
  deleteItemAsync: async (k: string) => void secure.delete(k),
}));
vi.mock("expo-constants", () => ({ default: { expoConfig: null } }));

process.env.EXPO_PUBLIC_API_URL = "http://api.test";


type Handler = (body: Record<string, unknown> | undefined) => { status: number; json: unknown };
const calls: { path: string; body: Record<string, unknown> | undefined }[] = [];

function mockFetch(routes: Record<string, Handler[]>) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = url.replace("http://api.test/api", "");
    const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ path, body });
    const queue = routes[path];
    const handler = queue && queue.length > 1 ? queue.shift()! : queue?.[0];
    if (!handler) throw new Error(`unexpected ${path}`);
    const { status, json } = handler(body);
    return new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
  });
}

const unauth = () => ({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." } } });
const user = { id: "u1", name: "Demo Client", email: "c@x.test", role: "CLIENT" };

beforeEach(async () => {
  calls.length = 0;
  secure.clear();
  await tokenStore.setTokens({ accessToken: "a1", refreshToken: "r1" });
});

describe("refresh and sign-out", () => {
  it("a rate-limited refresh (429) keeps the refresh token and does not end the session", async () => {
    mockFetch({
      "/auth/me": [unauth],
      "/auth/refresh": [() => ({ status: 429, json: { error: { code: "RATE_LIMITED", message: "Too many attempts." } } })],
    });
    const ended = vi.fn();
    const stop = onSessionEnded(ended);
    await expect(request("/auth/me")).rejects.toMatchObject({ code: "RATE_LIMITED", status: 429 });
    stop();
    expect(await tokenStore.getRefreshToken()).toBe("r1");
    expect(ended).not.toHaveBeenCalled();
  });

  it("a refused refresh (401) still clears the tokens and ends the session", async () => {
    mockFetch({ "/auth/me": [unauth], "/auth/refresh": [unauth] });
    const ended = vi.fn();
    const stop = onSessionEnded(ended);
    await expect(request("/auth/me")).rejects.toBeTruthy();
    stop();
    expect(await tokenStore.getRefreshToken()).toBeNull();
    expect(ended).toHaveBeenCalledOnce();
  });

  it("signing out with an expired access token revokes the current (rotated) refresh token", async () => {
    await tokenStore.setTokens({ accessToken: "expired", refreshToken: "r1" });
    mockFetch({
      "/auth/refresh": [() => ({ status: 200, json: { accessToken: "a2", refreshToken: "r2", user } })],
      "/auth/logout": [() => ({ status: 200, json: { ok: true } })],
    });
    await logoutCurrentSession();
    const logouts = calls.filter((c) => c.path === "/auth/logout");
    expect(logouts).toHaveLength(1);
    expect(logouts[0]?.body?.refreshToken).toBe("r2");
  });

  it("signing out when the session is already over sends no logout", async () => {
    await tokenStore.setTokens({ accessToken: "expired", refreshToken: "r1" });
    mockFetch({ "/auth/refresh": [unauth] });
    await logoutCurrentSession();
    expect(calls.filter((c) => c.path === "/auth/logout")).toHaveLength(0);
  });
});
