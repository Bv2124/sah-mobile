import { describe, expect, it } from "vitest";
import { REFRESH_MARGIN_MS, isFresh, tokenExpiresAt } from "../tokenExpiry";

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A token the way the API makes them: header.payload.signature. The signature is never read here. */
const tokenWith = (payload: unknown) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.signature`;

describe("tokenExpiresAt", () => {
  it("reads the expiry, in milliseconds", () => {
    expect(tokenExpiresAt(tokenWith({ sub: "u1", role: "CLIENT", exp: 1_800_000_000 }))).toBe(1_800_000_000_000);
  });

  it("copes with the URL-safe characters and missing padding JWTs use", () => {
    // a payload whose base64 contains "-" or "_" once made URL-safe
    const payload = { sub: "user??>>", role: "TECHNICIAN", exp: 1_800_000_123, note: "???>>>" };
    expect(Buffer.from(JSON.stringify(payload)).toString("base64url")).toMatch(/[-_]/);
    expect(tokenExpiresAt(tokenWith(payload))).toBe(1_800_000_123_000);
  });

  it("is null for anything that is not a readable token", () => {
    for (const bad of [null, undefined, "", "abc", "a.b", "a.!!!.c", tokenWith({ sub: "u1" }), tokenWith({ exp: "soon" }), tokenWith({ exp: Number.NaN }), `a.${b64url("text")}.c`]) {
      expect(tokenExpiresAt(bad), String(bad)).toBeNull();
    }
  });
});

describe("isFresh", () => {
  const now = 1_700_000_000_000;
  const expiringIn = (ms: number) => tokenWith({ exp: Math.floor((now + ms) / 1000) });

  it("is true while more than the margin is left", () => {
    expect(isFresh(expiringIn(10 * 60_000), now)).toBe(true);
    expect(isFresh(expiringIn(REFRESH_MARGIN_MS + 5_000), now)).toBe(true);
  });

  it("is false inside the margin, when expired, and when the token can't be read", () => {
    expect(isFresh(expiringIn(REFRESH_MARGIN_MS - 5_000), now)).toBe(false);
    expect(isFresh(expiringIn(-1_000), now)).toBe(false);
    expect(isFresh("garbage", now)).toBe(false);
    expect(isFresh(null, now)).toBe(false);
  });

  it("takes the margin as a parameter", () => {
    expect(isFresh(expiringIn(30_000), now, 10_000)).toBe(true);
    expect(isFresh(expiringIn(30_000), now, 40_000)).toBe(false);
  });
});
