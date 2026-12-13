import { describe, expect, it } from "vitest";
import type { PendingRequest } from "@/types/api";
import { groupByService, guardAction, localAllowedActions, projectListItem, projectService } from "../localRules";
import type { OutboxItem, OutboxType } from "../types";
import { EARLY, NOW, USER, makeListItem, makeService, postCheck, preCheck } from "./fixtures";

const checkEntry = (phase: "PRE" | "POST") => ({
  phase,
  items: [{ key: "arrived", checked: true }],
  homeConditionNote: null,
  recordedAt: "2026-12-09T04:05:00.000Z",
  recordedByName: USER.name,
});
const pending = (type: PendingRequest["type"]): PendingRequest => ({
  id: "req_1",
  type,
  reason: null,
  cancelReason: null,
  requestedById: USER.id,
  createdAt: "2026-12-09T04:10:00.000Z",
});

describe("guardAction: start", () => {
  it("lets an assigned service be started from 2 hours before its start time", () => {
    expect(guardAction(makeService(), { type: "start" }, NOW)).toBeNull();
    expect(guardAction(makeService(), { type: "start" }, new Date("2026-12-09T02:30:00.000Z"))).toBeNull(); // exactly 2 h before
  });

  it("says it is too early before that, in the API's words", () => {
    expect(guardAction(makeService(), { type: "start" }, EARLY)).toEqual({
      code: "TOO_EARLY",
      message: "You can start a service from 2 hours before its start time.",
    });
  });

  it("asks for payment first when the service is pay-before and not paid", () => {
    const unpaid = makeService({ paymentMode: "PAY_BEFORE", payment: { status: "PENDING", amountPaise: 1, method: null, paidAt: null } });
    expect(guardAction(unpaid, { type: "start" }, NOW)?.code).toBe("PAYMENT_REQUIRED");
    const paid = makeService({ paymentMode: "PAY_BEFORE", payment: { status: "PAID", amountPaise: 1, method: "RAZORPAY", paidAt: "2026-12-08T00:00:00.000Z" } });
    expect(guardAction(paid, { type: "start" }, NOW)).toBeNull();
  });

  it("lets the technician resume a pause the client approved, but not a hold staff put on", () => {
    const clientPause = makeService({ status: "ON_HOLD", hold: { byStaff: false, fromStatus: "IN_PROGRESS" } });
    expect(guardAction(clientPause, { type: "resume" }, NOW)).toBeNull();
    const staffHold = makeService({ status: "ON_HOLD", hold: { byStaff: true, fromStatus: "ASSIGNED" } });
    expect(guardAction(staffHold, { type: "resume" }, NOW)).toEqual({
      code: "FORBIDDEN",
      message: "Staff put this service on hold, so only staff can take it off hold.",
    });
    expect(localAllowedActions(staffHold, NOW)).not.toContain("resume");
  });

  it("uses paymentRequiredToStart, since the technician no longer gets the payment itself", () => {
    const blocked = makeService({ paymentMode: "PAY_BEFORE", payment: null, paymentRequiredToStart: true });
    expect(guardAction(blocked, { type: "start" }, NOW)?.code).toBe("PAYMENT_REQUIRED");
    const cleared = makeService({ paymentMode: "PAY_BEFORE", payment: null, paymentRequiredToStart: false });
    expect(guardAction(cleared, { type: "start" }, NOW)).toBeNull();
  });

  it("refuses a service that is not assigned, with its status in words", () => {
    expect(guardAction(makeService({ status: "IN_PROGRESS" }), { type: "start" }, NOW)).toEqual({
      code: "INVALID_STATUS",
      message: "This service is in progress, so you can't start it now.",
    });
    expect(guardAction(makeService({ status: "CANCELLED" }), { type: "start" }, NOW)?.message).toContain("cancelled");
  });

  it("skips the time and payment checks when showing an action that was already accepted", () => {
    expect(guardAction(makeService(), { type: "start" }, EARLY, { skipStartChecks: true })).toBeNull();
    expect(guardAction(makeService({ status: "COMPLETED" }), { type: "start" }, EARLY, { skipStartChecks: true })?.code).toBe("INVALID_STATUS");
  });
});

describe("guardAction: the checks, completing and requests", () => {
  const inProgress = (extra: Parameters<typeof makeService>[0] = {}) => makeService({ status: "IN_PROGRESS", ...extra });

  it("allows the pre-work check once, while in progress", () => {
    expect(guardAction(inProgress(), { type: "pre-check", payload: preCheck }, NOW)).toBeNull();
    expect(guardAction(inProgress({ checklists: [checkEntry("PRE")] }), { type: "pre-check", payload: preCheck }, NOW)?.code).toBe("ALREADY_SAVED");
    expect(guardAction(makeService(), { type: "pre-check", payload: preCheck }, NOW)?.code).toBe("INVALID_STATUS");
  });

  it("needs the pre-work check before the post-work check, and a note for every unticked item", () => {
    expect(guardAction(inProgress(), { type: "post-check", payload: postCheck }, NOW)?.code).toBe("PRE_CHECK_MISSING");
    const ready = inProgress({ checklists: [checkEntry("PRE")] });
    expect(guardAction(ready, { type: "post-check", payload: postCheck }, NOW)).toBeNull();
    const unticked = { phase: "POST" as const, items: [{ key: "arrived", checked: false }] };
    expect(guardAction(ready, { type: "post-check", payload: unticked }, NOW)?.code).toBe("NOTE_REQUIRED");
    const explained = { phase: "POST" as const, items: [{ key: "arrived", checked: false, note: "Client asked us to skip it" }] };
    expect(guardAction(ready, { type: "post-check", payload: explained }, NOW)).toBeNull();
    const done = inProgress({ checklists: [checkEntry("PRE"), checkEntry("POST")] });
    expect(guardAction(done, { type: "post-check", payload: postCheck }, NOW)?.code).toBe("ALREADY_SAVED");
  });

  it("completes only with both checks saved", () => {
    expect(guardAction(inProgress(), { type: "complete" }, NOW)?.code).toBe("CHECKLISTS_MISSING");
    expect(guardAction(inProgress({ checklists: [checkEntry("PRE")] }), { type: "complete" }, NOW)?.code).toBe("CHECKLISTS_MISSING");
    expect(guardAction(inProgress({ checklists: [checkEntry("PRE"), checkEntry("POST")] }), { type: "complete" }, NOW)).toBeNull();
    expect(guardAction(makeService({ checklists: [checkEntry("PRE"), checkEntry("POST")] }), { type: "complete" }, NOW)?.code).toBe("INVALID_STATUS");
  });

  it("asks to pause only while in progress and only once", () => {
    expect(guardAction(inProgress(), { type: "hold-request", payload: { reason: "Client unwell" } }, NOW)).toBeNull();
    expect(guardAction(inProgress({ pendingRequests: [pending("HOLD")] }), { type: "hold-request", payload: { reason: "x" } }, NOW)?.code).toBe("REQUEST_PENDING");
    expect(guardAction(makeService(), { type: "hold-request", payload: { reason: "x" } }, NOW)?.code).toBe("INVALID_STATUS");
  });

  it("resumes only a service that is on hold", () => {
    expect(guardAction(makeService({ status: "ON_HOLD" }), { type: "resume" }, NOW)).toBeNull();
    expect(guardAction(inProgress(), { type: "resume" }, NOW)?.message).toBe("This service is in progress, so you can't resume it now.");
  });

  it("asks to cancel while assigned, in progress or on hold, and only once", () => {
    const payload = { cancelReason: "CLIENT_UNREACHABLE" };
    for (const status of ["ASSIGNED", "IN_PROGRESS", "ON_HOLD"] as const) {
      expect(guardAction(makeService({ status }), { type: "cancel-request", payload }, NOW)).toBeNull();
    }
    expect(guardAction(makeService({ status: "COMPLETED" }), { type: "cancel-request", payload }, NOW)?.code).toBe("INVALID_STATUS");
    expect(guardAction(makeService({ pendingRequests: [pending("CANCEL")] }), { type: "cancel-request", payload }, NOW)?.code).toBe("REQUEST_PENDING");
  });

  it("allows nothing for anyone but the technician leading the service", () => {
    for (const myRole of ["CO_TECH", "CLIENT", "STAFF", null] as const) {
      expect(guardAction(makeService({ myRole }), { type: "start" }, NOW)).toEqual({
        code: "FORBIDDEN",
        message: "Only the technician leading this service can do that.",
      });
    }
  });
});

describe("localAllowedActions", () => {
  it("lists what the leading technician can do, in the API's order", () => {
    expect(localAllowedActions(makeService(), NOW)).toEqual(["start", "request-cancel", "request-co-tech"]);
    expect(localAllowedActions(makeService({ status: "IN_PROGRESS" }), NOW)).toEqual(["pre-check", "request-hold", "request-cancel", "request-co-tech"]);
    expect(localAllowedActions(makeService({ status: "IN_PROGRESS", checklists: [checkEntry("PRE")] }), NOW)).toEqual([
      "post-check",
      "request-hold",
      "request-cancel",
      "request-co-tech",
    ]);
    expect(localAllowedActions(makeService({ status: "IN_PROGRESS", checklists: [checkEntry("PRE"), checkEntry("POST")] }), NOW)).toEqual([
      "request-hold",
      "complete",
      "request-cancel",
      "request-co-tech",
    ]);
    expect(localAllowedActions(makeService({ status: "ON_HOLD" }), NOW)).toEqual(["resume", "request-cancel"]);
  });

  it("keeps Chat (which needs the live connection, not decided on the phone) while the status still has the chat open", () => {
    const withChat = (over: Parameters<typeof makeService>[0]) => makeService({ allowedActions: ["start", "request-cancel", "request-co-tech", "chat"], ...over });
    expect(localAllowedActions(withChat({}), NOW)).toEqual(["start", "request-cancel", "request-co-tech", "chat"]);
    expect(localAllowedActions(withChat({ status: "IN_PROGRESS" }), NOW)).toEqual(["pre-check", "request-hold", "request-cancel", "request-co-tech", "chat"]);
    expect(localAllowedActions(withChat({ status: "ON_HOLD" }), NOW)).toEqual(["resume", "request-cancel", "chat"]);
  });

  it("does not invent Chat when S@H did not offer it, and drops it once the waiting changes would finish the service", () => {
    expect(localAllowedActions(makeService(), NOW)).not.toContain("chat");
    expect(localAllowedActions(makeService({ status: "COMPLETED", allowedActions: ["chat"] }), NOW)).toEqual([]);
    expect(localAllowedActions(makeService({ status: "CANCELLED", allowedActions: ["chat"] }), NOW)).toEqual([]);
  });

  it("is empty for a co-technician, and for a finished service", () => {
    expect(localAllowedActions(makeService({ myRole: "CO_TECH" }), NOW)).toEqual([]);
    expect(localAllowedActions(makeService({ status: "COMPLETED" }), NOW)).toEqual([]);
    expect(localAllowedActions(makeService({ status: "CANCELLED" }), NOW)).toEqual([]);
  });

  it("stops offering a co-technician while one has been asked for", () => {
    expect(localAllowedActions(makeService({ pendingRequests: [pending("CO_TECH")] }), NOW)).toEqual(["start", "request-cancel"]);
  });
});

let nextId = 1;
const stored = (type: OutboxType, payload: OutboxItem["payload"] = {}, status: OutboxItem["status"] = "pending", at = "2026-12-09T04:00:00.000Z") => ({
  type,
  payload,
  status,
  clientActionId: `act-${nextId++}`,
  createdAt: at,
});

describe("projectService: the service as the person left it", () => {
  it("shows a waiting start as in progress, and offers the next step", () => {
    const base = makeService();
    const shown = projectService(base, [stored("start", {}, "pending", "2026-12-09T04:01:00.000Z")], USER, NOW);
    expect(shown.status).toBe("IN_PROGRESS");
    expect(shown.startedAt).toBe("2026-12-09T04:01:00.000Z");
    expect(shown.allowedActions).toEqual(["pre-check", "request-hold", "request-cancel", "request-co-tech"]);
  });

  it("walks the whole day offline: start, pre-work, post-work, complete", () => {
    const waiting = [
      stored("start", {}, "pending", "2026-12-09T04:01:00.000Z"),
      stored("pre-check", preCheck, "pending", "2026-12-09T04:02:00.000Z"),
      stored("post-check", postCheck, "pending", "2026-12-09T06:20:00.000Z"),
      stored("complete", {}, "pending", "2026-12-09T06:21:00.000Z"),
    ];
    const shown = projectService(makeService(), waiting, USER, NOW);
    expect(shown.status).toBe("COMPLETED");
    expect(shown.completedAt).toBe("2026-12-09T06:21:00.000Z");
    expect(shown.checklists.map((c) => c.phase)).toEqual(["PRE", "POST"]);
    expect(shown.checklists[0]).toMatchObject({ homeConditionNote: "Tidy", recordedByName: USER.name, recordedAt: "2026-12-09T04:02:00.000Z" });
    expect(shown.allowedActions).toEqual([]);
  });

  it("shows each step after the one before, so the next button appears while offline", () => {
    const afterPre = projectService(makeService(), [stored("start"), stored("pre-check", preCheck)], USER, NOW);
    expect(afterPre.allowedActions).toContain("post-check");
    expect(afterPre.allowedActions).not.toContain("complete");
    const afterPost = projectService(makeService(), [stored("start"), stored("pre-check", preCheck), stored("post-check", postCheck)], USER, NOW);
    expect(afterPost.allowedActions).toContain("complete");
  });

  it("shows waiting requests as pending, with a local id", () => {
    const base = makeService({ status: "IN_PROGRESS" });
    const hold = projectService(base, [stored("hold-request", { reason: "Client unwell" })], USER, NOW);
    expect(hold.pendingRequests).toHaveLength(1);
    expect(hold.pendingRequests[0]).toMatchObject({ type: "HOLD", reason: "Client unwell", requestedById: USER.id });
    expect(hold.pendingRequests[0]!.id.startsWith("local-")).toBe(true);
    const cancel = projectService(base, [stored("cancel-request", { cancelReason: "OTHER", note: "Flooded" })], USER, NOW);
    expect(cancel.pendingRequests[0]).toMatchObject({ type: "CANCEL", cancelReason: "OTHER", reason: "Flooded" });
  });

  it("brings a held service back to in progress when a resume is waiting", () => {
    expect(projectService(makeService({ status: "ON_HOLD" }), [stored("resume")], USER, NOW).status).toBe("IN_PROGRESS");
  });

  it("never changes the saved copy it was given", () => {
    const base = makeService();
    const snapshot = JSON.stringify(base);
    projectService(base, [stored("start"), stored("pre-check", preCheck)], USER, NOW);
    expect(JSON.stringify(base)).toBe(snapshot);
  });

  it("returns the saved copy itself when nothing waits", () => {
    const base = makeService();
    expect(projectService(base, [], USER, NOW)).toBe(base);
  });

  it("ignores failed actions: the service shows what S@H has", () => {
    const base = makeService();
    expect(projectService(base, [stored("start", {}, "failed")], USER, NOW)).toBe(base);
  });

  it("skips an action the server's copy already has, so showing it twice is harmless", () => {
    // The start went through and the server's copy now says in progress, but the waiting list was not yet cleaned up.
    const serverCopy = makeService({ status: "IN_PROGRESS", checklists: [checkEntry("PRE")], allowedActions: ["post-check"] });
    const shown = projectService(serverCopy, [stored("start"), stored("pre-check", preCheck)], USER, NOW);
    expect(shown).toBe(serverCopy);
  });

  it("does not apply an action that no longer fits, but still applies the ones that do", () => {
    // Another person cancelled it meanwhile: the waiting start cannot apply any more.
    const cancelled = makeService({ status: "CANCELLED", allowedActions: [] });
    expect(projectService(cancelled, [stored("start")], USER, NOW)).toBe(cancelled);
  });

  it("does not apply the time and payment checks again to an action that was already accepted", () => {
    // Stored while the visit was allowed to start; shown later (or with a different clock) it still shows as started.
    expect(projectService(makeService(), [stored("start")], USER, EARLY).status).toBe("IN_PROGRESS");
  });
});

describe("projectListItem", () => {
  it("shows the status a waiting action leads to", () => {
    expect(projectListItem(makeListItem(), [{ type: "start", status: "pending" }]).status).toBe("IN_PROGRESS");
    expect(projectListItem(makeListItem({ status: "ON_HOLD" }), [{ type: "resume", status: "pending" }]).status).toBe("IN_PROGRESS");
    expect(projectListItem(makeListItem({ status: "IN_PROGRESS" }), [{ type: "complete", status: "pending" }]).status).toBe("COMPLETED");
  });

  it("follows the whole chain in order", () => {
    const chain = [
      { type: "start", status: "pending" },
      { type: "complete", status: "pending" },
    ] as const;
    expect(projectListItem(makeListItem(), chain).status).toBe("COMPLETED");
  });

  it("leaves the row alone for failed actions, requests and checks", () => {
    const item = makeListItem();
    expect(projectListItem(item, [{ type: "start", status: "failed" }])).toBe(item);
    expect(projectListItem(item, [{ type: "pre-check", status: "pending" }, { type: "hold-request", status: "pending" }])).toBe(item);
  });
});

describe("groupByService", () => {
  const item = (id: number, serviceId: string, status: OutboxItem["status"]): OutboxItem => ({
    id,
    clientActionId: `a${id}`,
    userId: USER.id,
    serviceId,
    type: "start",
    payload: {},
    status,
    attempts: 0,
    lastError: null,
    createdAt: "2026-12-09T04:00:00.000Z",
  });

  it("splits each service's actions into waiting and failed, keeping their order", () => {
    const groups = groupByService([item(1, "a", "pending"), item(2, "b", "failed"), item(3, "a", "pending"), item(4, "a", "failed")]);
    expect(groups.get("a")?.waiting.map((i) => i.id)).toEqual([1, 3]);
    expect(groups.get("a")?.failed.map((i) => i.id)).toEqual([4]);
    expect(groups.get("b")).toEqual({ waiting: [], failed: [expect.objectContaining({ id: 2 })] });
    expect(groups.get("c")).toBeUndefined();
  });
});
