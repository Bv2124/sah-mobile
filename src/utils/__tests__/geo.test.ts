import { describe, expect, it } from "vitest";
import { MIN_GAP_MS, SHARE_DISTANCE_M, SHARE_EVERY_MS, WATCHER_SILENT_MS, distanceMeters, shouldFallbackPoll, shouldSend, toFix, type Fix } from "../geo";

const fix = (lat: number, lng: number, at: number): Fix => ({ lat, lng, accuracy: 10, at });

describe("distanceMeters", () => {
  it("is zero for the same place", () => {
    expect(distanceMeters({ lat: 12.97, lng: 77.59 }, { lat: 12.97, lng: 77.59 })).toBe(0);
  });
  it("measures a degree of latitude as about 111 km", () => {
    expect(distanceMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, -2);
  });
  it("shrinks a degree of longitude with latitude", () => {
    const atEquator = distanceMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 1 });
    const atBengaluru = distanceMeters({ lat: 13, lng: 77 }, { lat: 13, lng: 78 });
    expect(atBengaluru).toBeCloseTo(atEquator * Math.cos((13 * Math.PI) / 180), -2);
  });
  it("is the same both ways round, and finds 0.001° of latitude to be about 111 m", () => {
    const a = { lat: 12.9716, lng: 77.5946 };
    const b = { lat: 12.9726, lng: 77.5946 };
    expect(distanceMeters(a, b)).toBeCloseTo(distanceMeters(b, a), 6);
    expect(distanceMeters(a, b)).toBeGreaterThan(110);
    expect(distanceMeters(a, b)).toBeLessThan(112);
  });
  it("copes with the far side of the world without returning NaN", () => {
    expect(Number.isFinite(distanceMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 180 }))).toBe(true);
    expect(Number.isFinite(distanceMeters({ lat: 90, lng: 0 }, { lat: -90, lng: 0 }))).toBe(true);
  });
});

describe("shouldSend", () => {
  const last = fix(12.9716, 77.5946, 1_000_000);

  it("always sends the first position", () => {
    expect(shouldSend(null, last)).toBe(true);
  });
  it("sends after 30 seconds even if the technician hasn't moved", () => {
    expect(shouldSend(last, fix(12.9716, 77.5946, last.at + SHARE_EVERY_MS))).toBe(true);
    expect(shouldSend(last, fix(12.9716, 77.5946, last.at + SHARE_EVERY_MS - 1))).toBe(false);
  });
  it("sends sooner when they have moved 50 metres", () => {
    const moved = fix(12.9716 + 0.0005, 77.5946, last.at + 10_000); // ≈ 55 m north
    expect(distanceMeters(last, moved)).toBeGreaterThan(SHARE_DISTANCE_M);
    expect(shouldSend(last, moved)).toBe(true);
  });
  it("does not send for a small move", () => {
    const nudged = fix(12.9716 + 0.0002, 77.5946, last.at + 10_000); // ≈ 22 m
    expect(shouldSend(last, nudged)).toBe(false);
  });
  it("never sends two positions closer than the minimum gap, however far apart they are", () => {
    const far = fix(13.5, 77.5946, last.at + MIN_GAP_MS - 1);
    expect(shouldSend(last, far)).toBe(false);
    expect(shouldSend(last, { ...far, at: last.at + MIN_GAP_MS })).toBe(true);
  });
  it("sends on the 30-second timer even if they haven't moved, but still keeps the minimum gap", () => {
    const still = fix(12.9716, 77.5946, last.at + 10_000);
    expect(shouldSend(last, still)).toBe(false);
    expect(shouldSend(last, still, true)).toBe(true);
    expect(shouldSend(last, { ...still, at: last.at + MIN_GAP_MS - 1 }, true)).toBe(false);
  });
});

describe("toFix", () => {
  it("keeps a good position and rounds the accuracy", () => {
    expect(toFix({ latitude: 12.97, longitude: 77.59, accuracy: 12.6 }, 5)).toEqual({ lat: 12.97, lng: 77.59, accuracy: 13, at: 5 });
  });
  it("treats a missing or invalid accuracy as unknown", () => {
    expect(toFix({ latitude: 1, longitude: 2, accuracy: null }, 0)?.accuracy).toBeNull();
    expect(toFix({ latitude: 1, longitude: 2, accuracy: -1 }, 0)?.accuracy).toBeNull();
    expect(toFix({ latitude: 1, longitude: 2, accuracy: Number.NaN }, 0)?.accuracy).toBeNull();
    expect(toFix({ latitude: 1, longitude: 2, accuracy: 1e9 }, 0)?.accuracy).toBeNull();
    expect(toFix({ latitude: 1, longitude: 2, accuracy: 0 }, 0)?.accuracy).toBe(0);
  });
  it("refuses a position that isn't a real place", () => {
    expect(toFix({ latitude: Number.NaN, longitude: 2, accuracy: 5 }, 0)).toBeNull();
    expect(toFix({ latitude: 91, longitude: 2, accuracy: 5 }, 0)).toBeNull();
    expect(toFix({ latitude: 1, longitude: -181, accuracy: 5 }, 0)).toBeNull();
    expect(toFix({ latitude: 1, longitude: Number.POSITIVE_INFINITY, accuracy: 5 }, 0)).toBeNull();
  });
});

describe("shouldFallbackPoll", () => {
  const t0 = 1_000_000;

  it("leaves everything to the watcher while it keeps reporting", () => {
    expect(shouldFallbackPoll(t0 + 10_000, t0, null)).toBe(false);
    expect(shouldFallbackPoll(t0 + WATCHER_SILENT_MS, t0, null)).toBe(false);
  });

  it("reads the position directly once the watcher has been silent for more than a minute", () => {
    expect(shouldFallbackPoll(t0 + WATCHER_SILENT_MS + 1, t0, null)).toBe(true);
  });

  it("spaces fallback reads 30 seconds apart while the watcher stays silent", () => {
    const now = t0 + 120_000;
    expect(shouldFallbackPoll(now, t0, now - 10_000)).toBe(false);
    expect(shouldFallbackPoll(now, t0, now - SHARE_EVERY_MS)).toBe(true);
  });

  it("goes back to the watcher as soon as it reports again", () => {
    const now = t0 + 120_000;
    expect(shouldFallbackPoll(now, now - 5_000, now - 40_000)).toBe(false);
  });
});
