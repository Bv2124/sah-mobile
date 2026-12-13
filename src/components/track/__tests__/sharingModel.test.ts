import { describe, expect, it } from "vitest";
import { sharesLocation, sharingState, toPermissionState, type SharingFacts } from "../sharingModel";

describe("sharesLocation", () => {
  const open = { open: true, availableFrom: "2026-12-09T08:30:00Z" };
  const closed = { open: false, availableFrom: "2026-12-09T08:30:00Z" };

  it("is true for the technician leading a service while the window is open", () => {
    expect(sharesLocation({ myRole: "PRIMARY", status: "ASSIGNED", locationWindow: open })).toBe(true);
    expect(sharesLocation({ myRole: "PRIMARY", status: "IN_PROGRESS", locationWindow: open })).toBe(true);
    expect(sharesLocation({ myRole: "PRIMARY", status: "ON_HOLD", locationWindow: open })).toBe(true);
  });
  it("is false before the window opens", () => {
    expect(sharesLocation({ myRole: "PRIMARY", status: "ASSIGNED", locationWindow: closed })).toBe(false);
  });
  it("is false for a co-technician, or someone with no part in the service", () => {
    expect(sharesLocation({ myRole: "CO_TECH", status: "ASSIGNED", locationWindow: open })).toBe(false);
    expect(sharesLocation({ myRole: null, status: "ASSIGNED", locationWindow: open })).toBe(false);
  });
  it("stops as soon as the service is complete or cancelled, even if the window data hasn't caught up", () => {
    expect(sharesLocation({ myRole: "PRIMARY", status: "COMPLETED", locationWindow: open })).toBe(false);
    expect(sharesLocation({ myRole: "PRIMARY", status: "CANCELLED", locationWindow: open })).toBe(false);
  });
});

describe("toPermissionState", () => {
  it("maps the phone's answers", () => {
    expect(toPermissionState({ status: "granted", granted: true, canAskAgain: true })).toBe("granted");
    expect(toPermissionState({ status: "undetermined", granted: false, canAskAgain: true })).toBe("ask");
    expect(toPermissionState({ status: "denied", granted: false, canAskAgain: true })).toBe("denied");
    expect(toPermissionState({ status: "denied", granted: false, canAskAgain: false })).toBe("blocked");
  });
});

describe("sharingState", () => {
  const base: SharingFacts = { eligible: true, wanted: true, permission: "granted", appActive: true, ended: false, failed: false, sent: true };
  const state = (over: Partial<SharingFacts>) => sharingState({ ...base, ...over });

  it("shows nothing when this service doesn't call for sharing", () => {
    expect(state({ eligible: false })).toBe("off");
    expect(state({ eligible: false, permission: "denied", ended: true })).toBe("off");
  });
  it("explains and asks before the phone's own question", () => {
    expect(state({ permission: "ask", sent: false })).toBe("ask");
  });
  it("tells the person when location is refused, and whether they can be asked again", () => {
    expect(state({ permission: "denied" })).toBe("denied");
    expect(state({ permission: "blocked" })).toBe("blocked");
  });
  it("says sharing only once a position has really gone out", () => {
    expect(state({ sent: false })).toBe("starting");
    expect(state({ permission: "unknown", sent: false })).toBe("starting");
    expect(state({})).toBe("sharing");
  });
  it("pauses in the background and reports a phone that can't find its position", () => {
    expect(state({ appActive: false })).toBe("paused");
    expect(state({ failed: true })).toBe("unavailable");
    expect(state({ failed: true, appActive: false })).toBe("paused");
  });
  it("respects Stop, and the server ending sharing, above everything else", () => {
    expect(state({ wanted: false })).toBe("stopped");
    expect(state({ wanted: false, permission: "denied" })).toBe("stopped");
    expect(state({ ended: true })).toBe("ended");
    expect(state({ ended: true, wanted: false })).toBe("ended");
  });
});
