import { describe, expect, it } from "vitest";
import type { LocationPoint, ServiceDetail } from "@/types/api";
import { STALE_AFTER_MS, agoText, isStale, liveFromText, locationHint, mapSummary, newerPoint } from "../trackText";

const at = (iso: string) => new Date(iso);
const point = (updatedAt: string, lat = 12.9): LocationPoint => ({ lat, lng: 77.6, accuracy: 10, updatedAt });

describe("agoText", () => {
  const now = at("2026-12-09T10:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it("says just now for the first few seconds, and never goes negative if the clocks differ", () => {
    expect(agoText(ago(0), now)).toBe("Updated just now");
    expect(agoText(ago(4_000), now)).toBe("Updated just now");
    expect(agoText(ago(-30_000), now)).toBe("Updated just now");
  });
  it("counts seconds, minutes and hours", () => {
    expect(agoText(ago(20_000), now)).toBe("Updated 20 seconds ago");
    expect(agoText(ago(59_999), now)).toBe("Updated 59 seconds ago");
    expect(agoText(ago(60_000), now)).toBe("Updated 1 minute ago");
    expect(agoText(ago(3 * 60_000 + 5_000), now)).toBe("Updated 3 minutes ago");
    expect(agoText(ago(60 * 60_000), now)).toBe("Updated 1 hour ago");
    expect(agoText(ago(5 * 3_600_000), now)).toBe("Updated 5 hours ago");
  });
  it("switches to the date and time (Asia/Kolkata) after a day", () => {
    expect(agoText("2026-12-07T08:30:00Z", now)).toBe("Updated Mon 7 Dec, 14:00");
  });
});

describe("liveFromText", () => {
  it("shows just the time when it opens today (Asia/Kolkata)", () => {
    expect(liveFromText("2026-12-09T08:30:00Z", at("2026-12-09T03:00:00Z"))).toBe("Live location from 14:00");
  });
  it("adds the day when it opens another day", () => {
    expect(liveFromText("2026-12-10T00:30:00Z", at("2026-12-09T03:00:00Z"))).toBe("Live location from Thu 10 Dec, 06:00");
  });
  it("goes by the Kolkata calendar, not UTC", () => {
    // Same UTC day, but 19:00Z is already 00:30 on the 10th in Kolkata while 18:00Z is 23:30 on the 9th: different days.
    expect(liveFromText("2026-12-09T19:00:00Z", at("2026-12-09T18:00:00Z"))).toBe("Live location from Thu 10 Dec, 00:30");
    // Different UTC days, but both are on the 10th in Kolkata (00:10 and 06:00): the same day, so just the time.
    expect(liveFromText("2026-12-10T00:30:00Z", at("2026-12-09T18:40:00Z"))).toBe("Live location from 06:00");
  });
});

describe("isStale", () => {
  const now = at("2026-12-09T10:00:00Z");
  it("flags a position older than two minutes", () => {
    expect(isStale(point(new Date(now.getTime() - STALE_AFTER_MS).toISOString()), now)).toBe(false);
    expect(isStale(point(new Date(now.getTime() - STALE_AFTER_MS - 1).toISOString()), now)).toBe(true);
  });
});

describe("newerPoint", () => {
  it("keeps the newest position", () => {
    const older = point("2026-12-09T10:00:00Z", 1);
    const newer = point("2026-12-09T10:00:30Z", 2);
    expect(newerPoint(undefined, older)).toBe(older);
    expect(newerPoint(null, older)).toBe(older);
    expect(newerPoint(older, newer)).toBe(newer);
    expect(newerPoint(newer, older)).toBe(newer);
  });
  it("takes an equal time as the newer one (same moment, latest delivery)", () => {
    const a = point("2026-12-09T10:00:00Z", 1);
    const b = point("2026-12-09T10:00:00Z", 2);
    expect(newerPoint(a, b)).toBe(b);
  });
});

describe("locationHint", () => {
  const base: Pick<ServiceDetail, "status" | "allowedActions" | "primary" | "locationWindow"> = {
    status: "ASSIGNED",
    allowedActions: ["cancel", "chat"],
    primary: { id: "t1", name: "Demo Technician", phone: "9", assignedAt: "2026-12-08T00:00:00Z" },
    locationWindow: { open: false, availableFrom: "2026-12-09T08:30:00Z" },
  };
  const now = at("2026-12-09T03:00:00Z");

  it("tells the client when live location starts", () => {
    expect(locationHint(base, now)).toBe("Live location from 14:00");
  });
  it("says nothing once tracking is open (the button shows instead)", () => {
    expect(locationHint({ ...base, allowedActions: ["track"], locationWindow: { ...base.locationWindow, open: true } }, now)).toBeNull();
    expect(locationHint({ ...base, locationWindow: { ...base.locationWindow, open: true } }, now)).toBeNull();
  });
  it("says nothing without a technician, or once the service has ended", () => {
    expect(locationHint({ ...base, status: "UNASSIGNED", primary: null }, now)).toBeNull();
    expect(locationHint({ ...base, status: "COMPLETED" }, now)).toBeNull();
    expect(locationHint({ ...base, status: "CANCELLED" }, now)).toBeNull();
  });
});

describe("mapSummary", () => {
  it("describes the map in words", () => {
    expect(mapSummary("Asha", true)).toContain("Asha");
    expect(mapSummary(null, false)).toContain("will appear");
    expect(mapSummary("Asha", false)).toContain("will appear");
  });
});
