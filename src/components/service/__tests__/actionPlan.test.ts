import { describe, expect, it } from "vitest";
import type { MyRole, ServiceAction, ServiceStatus } from "@/types/api";
import { hasActions, planActions } from "../actionPlan";

function service(status: ServiceStatus, allowedActions: ServiceAction[], myRole: MyRole | null = "PRIMARY") {
  return { myRole, status, allowedActions };
}

describe("planActions: who gets buttons", () => {
  it("gives nothing to anyone who is not leading the service, whatever the list says", () => {
    const everything: ServiceAction[] = ["start", "pre-check", "post-check", "complete", "resume", "request-hold", "request-cancel", "request-co-tech"];
    for (const role of ["CLIENT", "CO_TECH", "STAFF", null] as const) {
      const plan = planActions(service("ASSIGNED", everything, role));
      expect(plan).toEqual({ primary: [], secondary: [] });
      expect(hasActions(plan)).toBe(false);
    }
  });
});

describe("planActions: Start work", () => {
  it("shows Start work when the API lists it", () => {
    expect(planActions(service("ASSIGNED", ["start", "request-cancel", "request-co-tech"])).primary).toEqual(["start"]);
  });

  it("shows Start work on an ASSIGNED service even when the API does not list it (e.g. too early), so the API can say why", () => {
    const plan = planActions(service("ASSIGNED", ["request-cancel", "request-co-tech"]));
    expect(plan.primary).toEqual(["start"]);
    expect(plan.secondary).toEqual(["request-cancel", "request-co-tech"]);
  });

  it("shows Start work on an ASSIGNED service with an empty list", () => {
    expect(planActions(service("ASSIGNED", [])).primary).toEqual(["start"]);
  });

  it("does not show Start work once the service is under way, finished or cancelled", () => {
    for (const status of ["UNASSIGNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"] as const) {
      expect(planActions(service(status, [])).primary).not.toContain("start");
    }
  });

  it("is not duplicated when both the list and the status say so", () => {
    expect(planActions(service("ASSIGNED", ["start"])).primary).toEqual(["start"]);
  });
});

describe("planActions: the day's steps", () => {
  it("shows the pre-work check first, and nothing else to do but ask for things", () => {
    const plan = planActions(service("IN_PROGRESS", ["pre-check", "request-hold", "request-cancel", "request-co-tech"]));
    expect(plan.primary).toEqual(["pre-check"]);
    expect(plan.secondary).toEqual(["request-hold", "request-cancel", "request-co-tech"]);
  });

  it("shows the post-work check once the pre-work check is saved", () => {
    expect(planActions(service("IN_PROGRESS", ["post-check", "request-hold"])).primary).toEqual(["post-check"]);
  });

  it("shows Complete only when the API lists it", () => {
    expect(planActions(service("IN_PROGRESS", ["request-hold"])).primary).toEqual([]);
    expect(planActions(service("IN_PROGRESS", ["complete", "request-hold"])).primary).toEqual(["complete"]);
  });

  it("keeps the buttons in a fixed order, whatever order the API lists them in", () => {
    const plan = planActions(service("IN_PROGRESS", ["request-co-tech", "complete", "post-check", "request-hold", "pre-check", "request-cancel"]));
    expect(plan.primary).toEqual(["pre-check", "post-check", "complete"]);
    expect(plan.secondary).toEqual(["request-hold", "request-cancel", "request-co-tech"]);
  });

  it("drops a request button while that request is pending (the API stops listing it)", () => {
    const plan = planActions(service("IN_PROGRESS", ["post-check", "request-cancel", "request-co-tech"]));
    expect(plan.secondary).toEqual(["request-cancel", "request-co-tech"]);
  });

  it("shows Resume and a cancel request while the service is on hold", () => {
    const plan = planActions(service("ON_HOLD", ["resume", "request-cancel"]));
    expect(plan.primary).toEqual(["resume"]);
    expect(plan.secondary).toEqual(["request-cancel"]);
  });
});

describe("planActions: nothing to do", () => {
  it("is empty for a finished or cancelled service", () => {
    expect(hasActions(planActions(service("COMPLETED", [])))).toBe(false);
    expect(hasActions(planActions(service("CANCELLED", [])))).toBe(false);
  });

  it("ignores actions that have no button here (chat, track, review, the client's and staff actions)", () => {
    const plan = planActions(service("IN_PROGRESS", ["chat", "track", "review", "pay", "cancel", "assign", "approve-hold", "decline-hold"]));
    expect(plan).toEqual({ primary: [], secondary: [] });
  });

  it("reports whether there is anything to show", () => {
    expect(hasActions({ primary: [], secondary: ["request-hold"] })).toBe(true);
    expect(hasActions({ primary: ["resume"], secondary: [] })).toBe(true);
    expect(hasActions({ primary: [], secondary: [] })).toBe(false);
  });
});
