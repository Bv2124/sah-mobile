// The phone's "forgot password" request (api/auth.ts): public, no sign-in, always just { ok: true }.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgotPassword } from "@/api/auth";

vi.mock("expo-secure-store", () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));
vi.mock("expo-constants", () => ({ default: { expoConfig: null } }));

process.env.EXPO_PUBLIC_API_URL = "http://api.test";

const calls: { url: string; init: RequestInit }[] = [];
beforeEach(() => {
  calls.length = 0;
});

function answer(status: number, json: unknown) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
  });
}

describe("forgotPassword", () => {
  it("posts the email to the public endpoint without any sign-in", async () => {
    answer(200, { ok: true });
    await expect(forgotPassword("asha@example.test")).resolves.toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("http://api.test/api/auth/forgot-password");
    expect(calls[0]!.init.method).toBe("POST");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ email: "asha@example.test" });
    expect(new Headers(calls[0]!.init.headers).get("authorization")).toBeNull();
  });

  it("shows the API's refusal, for example the rate limit, as an error with its message", async () => {
    answer(429, { error: { code: "RATE_LIMITED", message: "Too many attempts. Please wait a few minutes and try again." } });
    await expect(forgotPassword("asha@example.test")).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
  });
});
