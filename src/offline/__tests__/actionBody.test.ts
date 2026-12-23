import { describe, expect, it } from "vitest";
import { SEND_BOOKING_ACTION_ID, SEND_OCCURRED_AT } from "@/constants/features";
import { actionBase, LIVE_SEND_WINDOW_MS } from "../actionBody";

const tapped = "2026-12-09T04:10:00.000Z";
const tappedMs = new Date(tapped).getTime();
const action = { clientActionId: "act-1", occurredAt: tapped, type: "start" as const };
/** Ten minutes later: the action had to wait (no signal). */
const waitedMs = tappedMs + 10 * 60_000;

describe("actionBase", () => {
  it("ships with both optional API fields switched on", () => {
    expect(SEND_OCCURRED_AT).toBe(true);
    expect(SEND_BOOKING_ACTION_ID).toBe(true);
  });

  it("sends the phone's time of the tap as occurredAt on start and complete when the action had to wait", () => {
    expect(actionBase(action, true, waitedMs)).toEqual({ clientActionId: "act-1", occurredAt: tapped });
    expect(actionBase({ ...action, type: "complete" }, true, waitedMs)).toEqual({ clientActionId: "act-1", occurredAt: tapped });
  });

  it("sends nothing for an action sent live, so a fast phone clock can't get an ordinary online tap refused", () => {
    expect(actionBase(action, true, tappedMs)).toEqual({ clientActionId: "act-1" });
    expect(actionBase(action, true, tappedMs + LIVE_SEND_WINDOW_MS)).toEqual({ clientActionId: "act-1" });
    expect(actionBase(action, true, tappedMs + LIVE_SEND_WINDOW_MS + 1)).toEqual({ clientActionId: "act-1", occurredAt: tapped });
  });

  it("never sends occurredAt on the other actions (the API refuses it there)", () => {
    for (const type of ["resume", "pre-check", "post-check", "hold-request", "cancel-request"] as const) {
      expect(actionBase({ ...action, type }, true, waitedMs)).toEqual({ clientActionId: "act-1" });
    }
  });

  it("leaves occurredAt out when switched off", () => {
    expect(actionBase(action, false, waitedMs)).toEqual({ clientActionId: "act-1" });
  });

  it("leaves occurredAt out when there is no time (Retry without time)", () => {
    expect(actionBase({ clientActionId: "act-1", type: "start" }, true, waitedMs)).toEqual({ clientActionId: "act-1" });
  });
});
