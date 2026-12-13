import { describe, expect, it } from "vitest";
import { encodeMapCommand, isValidPoint, parseMapEvent } from "../mapProtocol";

describe("encodeMapCommand", () => {
  it("is JSON the map page can read", () => {
    const text = encodeMapCommand({ type: "technician", lat: 11.0168, lng: 76.9558, accuracy: 12.5 });
    expect(JSON.parse(text)).toEqual({ type: "technician", lat: 11.0168, lng: 76.9558, accuracy: 12.5 });
    expect(JSON.parse(encodeMapCommand({ type: "clearTechnician" }))).toEqual({ type: "clearTechnician" });
  });
});

describe("parseMapEvent", () => {
  it("reads 'ready' and 'error'", () => {
    expect(parseMapEvent('{"type":"ready"}')).toEqual({ type: "ready" });
    expect(parseMapEvent('{"type":"error","reason":"tiles"}')).toEqual({ type: "error", reason: "tiles" });
  });

  it("gives an error without a reason a reason, and keeps it short", () => {
    expect(parseMapEvent('{"type":"error"}')).toEqual({ type: "error", reason: "unknown" });
    const long = parseMapEvent(JSON.stringify({ type: "error", reason: "x".repeat(500) }));
    expect(long?.type === "error" && long.reason.length).toBe(100);
  });

  it("ignores anything else: other messages, text that isn't JSON, values that aren't objects", () => {
    for (const data of ['{"type":"hello"}', "{}", "not json", "", "null", "42", '"ready"', "[]", '{"type":5}']) {
      expect(parseMapEvent(data), data).toBeNull();
    }
  });
});

describe("isValidPoint", () => {
  it("accepts real places, including the edges of the world", () => {
    expect(isValidPoint({ lat: 11.0168, lng: 76.9558 })).toBe(true);
    expect(isValidPoint({ lat: 90, lng: 180 })).toBe(true);
    expect(isValidPoint({ lat: -90, lng: -180 })).toBe(true);
    expect(isValidPoint({ lat: 0, lng: 0 })).toBe(true);
  });

  it("refuses text, nothing, infinity and places outside the world", () => {
    for (const point of [
      { lat: "11", lng: 76 },
      { lat: 11, lng: undefined },
      { lat: null, lng: null },
      { lat: Number.NaN, lng: 76 },
      { lat: Number.POSITIVE_INFINITY, lng: 76 },
      { lat: 90.1, lng: 76 },
      { lat: 11, lng: -180.1 },
    ]) {
      expect(isValidPoint(point), JSON.stringify(point)).toBe(false);
    }
  });
});
