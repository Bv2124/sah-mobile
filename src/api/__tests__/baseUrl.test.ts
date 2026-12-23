import { describe, expect, it, vi } from "vitest";
import { resolveApiRoot } from "@/api/baseUrl";

vi.mock("expo-constants", () => ({ default: { expoConfig: null } }));

describe("resolveApiRoot", () => {
  it("development: uses EXPO_PUBLIC_API_URL as written, even plain http", () => {
    expect(resolveApiRoot({ env: "http://192.168.1.10:4000/", dev: true })).toEqual({ root: "http://192.168.1.10:4000" });
  });

  it("development: falls back to the computer running Metro on port 4000", () => {
    expect(resolveApiRoot({ env: undefined, dev: true, hostUri: "192.168.1.5:8081" })).toEqual({ root: "http://192.168.1.5:4000" });
    expect(resolveApiRoot({ env: "  ", dev: true, hostUri: "10.0.0.2:8081" })).toEqual({ root: "http://10.0.0.2:4000" });
  });

  it("development: no address and no Metro host is 'missing'", () => {
    expect(resolveApiRoot({ env: undefined, dev: true })).toEqual({ root: null, problem: "missing" });
  });

  it("release: accepts an https address", () => {
    expect(resolveApiRoot({ env: "https://api.sah.example", dev: false })).toEqual({ root: "https://api.sah.example" });
  });

  it("release: refuses plain http", () => {
    expect(resolveApiRoot({ env: "http://api.sah.example", dev: false })).toEqual({ root: null, problem: "insecure" });
    expect(resolveApiRoot({ env: "http://192.168.1.10:4000", dev: false })).toEqual({ root: null, problem: "insecure" });
  });

  it("release: refuses the CHANGE-ME placeholder from eas.json", () => {
    expect(resolveApiRoot({ env: "https://CHANGE-ME.example", dev: false })).toEqual({ root: null, problem: "insecure" });
  });

  it("release: never falls back to the Metro host", () => {
    expect(resolveApiRoot({ env: undefined, dev: false, hostUri: "192.168.1.5:8081" })).toEqual({ root: null, problem: "missing" });
  });

  it("drops a trailing slash or /api, because the client adds /api itself", () => {
    expect(resolveApiRoot({ env: "https://api.sah.example/api", dev: false })).toEqual({ root: "https://api.sah.example" });
    expect(resolveApiRoot({ env: "https://api.sah.example/api/", dev: false })).toEqual({ root: "https://api.sah.example" });
  });
});
