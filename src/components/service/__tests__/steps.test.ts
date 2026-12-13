import { describe, expect, it } from "vitest";
import type { ChecklistEntry, ChecklistPhase, ServiceDetail, ServiceStatus } from "@/types/api";
import { STEP_COUNT, STEP_MARKS, STEP_STATE_WORDS, stepAccessibilityLabel, stepsFor, type StepInfo, type StepState } from "../steps";

function makeService(overrides: Partial<ServiceDetail> = {}): ServiceDetail {
  return {
    id: "svc1",
    code: "SAH-000123",
    number: 123,
    type: "HOUSEHOLD",
    status: "ASSIGNED",
    region: { id: "r1", name: "Bengaluru" },
    address: "12 MG Road",
    lat: 12.9716,
    lng: 77.5946,
    priority: "MEDIUM",
    careNotes: "Mind the dog.",
    paymentMode: "PAY_AFTER",
    startAt: "2026-12-09T08:30:00.000Z",
    endAt: "2026-12-09T10:30:00.000Z",
    overnight: false,
    extensionApproved: false,
    isSample: false,
    amountPaise: 80000,
    createdAt: "2026-12-01T05:00:00.000Z",
    startedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    cancelNote: null,
    client: { id: "c1", name: "Demo Client", phone: "+919800000001" },
    primary: { id: "t1", name: "Demo Technician", phone: "+919800000002", assignedAt: "2026-12-02T05:00:00.000Z" },
    coTechs: [],
    checklists: [],
    payment: null,
    review: null,
    pendingRequests: [],
    locationWindow: { open: false, availableFrom: "2026-12-09T06:30:00.000Z" },
    myRole: "PRIMARY",
    allowedActions: [],
    ...overrides,
  };
}

const check = (phase: ChecklistPhase): ChecklistEntry => ({
  phase,
  items: [{ key: "area_safe", checked: true }],
  homeConditionNote: phase === "PRE" ? "All fine." : null,
  recordedAt: "2026-12-09T08:40:00.000Z",
  recordedByName: "Demo Technician",
});

const review = { rating: 4, comment: null, createdAt: "2026-12-09T10:00:00.000Z" };

const states = (steps: StepInfo[]) => steps.map((s) => s.state);
const notes = (steps: StepInfo[]) => steps.map((s) => s.note);

describe("stepsFor – the six steps", () => {
  it("always returns the six steps, numbered 1 to 6 with the exact labels", () => {
    for (const status of ["UNASSIGNED", "ASSIGNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"] as const) {
      const steps = stepsFor(makeService({ status }));
      expect(steps.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(steps.map((s) => s.label)).toEqual([
        "Start work",
        "Pre-work check",
        "Do the service",
        "Post-work check",
        "Client review",
        "Complete",
      ]);
    }
  });

  it("assigned, not started: Start work is current and says what to do", () => {
    const steps = stepsFor(makeService({ status: "ASSIGNED" }));
    expect(states(steps)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(notes(steps)).toEqual(["Tap Start work when you arrive.", undefined, undefined, undefined, "No review yet.", undefined]);
  });

  it("assigned, pay-before and unpaid: Start work says payment is needed first", () => {
    const [first] = stepsFor(makeService({ status: "ASSIGNED", paymentRequiredToStart: true }));
    expect(first?.note).toBe("Payment needed before starting. The client can pay in their app.");
  });

  it("unassigned: Start work is current and says it is waiting for a coordinator", () => {
    const steps = stepsFor(makeService({ status: "UNASSIGNED", primary: null, myRole: null }));
    expect(states(steps)[0]).toBe("current");
    expect(steps[0]?.note).toBe("Waiting for a coordinator to assign this service.");
  });

  it("started, nothing saved yet: the pre-work check is current", () => {
    const steps = stepsFor(makeService({ status: "IN_PROGRESS", startedAt: "2026-12-09T08:35:00.000Z" }));
    expect(states(steps)).toEqual(["done", "current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(steps[1]?.note).toBeUndefined();
  });

  it("pre-work check saved: Do the service is current and Post-work check is next", () => {
    const steps = stepsFor(makeService({ status: "IN_PROGRESS", checklists: [check("PRE")] }));
    expect(states(steps)).toEqual(["done", "done", "current", "upcoming", "upcoming", "upcoming"]);
    expect(steps[2]?.note).toBe("Do the work, then save the post-work check.");
    expect(steps[3]?.note).toBeUndefined();
  });

  it("post-work check saved: steps 3 and 4 are done and the client review is current", () => {
    const steps = stepsFor(makeService({ status: "IN_PROGRESS", checklists: [check("PRE"), check("POST")] }));
    expect(states(steps)).toEqual(["done", "done", "done", "done", "current", "upcoming"]);
    expect(steps[4]?.note).toBe("Ask the client to leave a review in their app.");
  });

  it("the order the checks were saved in does not matter", () => {
    const steps = stepsFor(makeService({ status: "IN_PROGRESS", checklists: [check("POST"), check("PRE")] }));
    expect(states(steps)).toEqual(["done", "done", "done", "done", "current", "upcoming"]);
  });

  it("reviewed but not completed: the review shows its rating and Complete is current", () => {
    const steps = stepsFor(makeService({ status: "IN_PROGRESS", checklists: [check("PRE"), check("POST")], review }));
    expect(states(steps)).toEqual(["done", "done", "done", "done", "done", "current"]);
    expect(steps[4]?.note).toBe("Reviewed: 4 out of 5.");
    expect(steps[5]?.note).toBeUndefined();
  });

  it("completed with a review: everything is done and nothing is current", () => {
    const steps = stepsFor(
      makeService({ status: "COMPLETED", startedAt: "2026-12-09T08:35:00.000Z", checklists: [check("PRE"), check("POST")], review: { ...review, rating: 5 } }),
    );
    expect(states(steps)).toEqual(["done", "done", "done", "done", "done", "done"]);
    expect(steps[4]?.note).toBe("Reviewed: 5 out of 5.");
  });

  it("completed without a review: nothing is current and the review says so", () => {
    const steps = stepsFor(makeService({ status: "COMPLETED", checklists: [check("PRE"), check("POST")] }));
    expect(states(steps)).toEqual(["done", "done", "done", "done", "upcoming", "done"]);
    expect(steps[4]?.note).toBe("No review yet.");
  });

  it("started because startedAt is set, even if the status has not caught up", () => {
    const steps = stepsFor(makeService({ status: "ASSIGNED", startedAt: "2026-12-09T08:35:00.000Z" }));
    expect(states(steps)[0]).toBe("done");
  });
});

describe("stepsFor – on hold", () => {
  it("says the service is on hold on the current step, instead of that step's usual note", () => {
    const steps = stepsFor(makeService({ status: "ON_HOLD", checklists: [check("PRE")] }));
    expect(states(steps)).toEqual(["done", "done", "current", "upcoming", "upcoming", "upcoming"]);
    expect(steps[2]?.note).toBe("On hold – waiting to resume.");
  });

  it("puts the on-hold note on the pre-work check when nothing has been saved yet", () => {
    const steps = stepsFor(makeService({ status: "ON_HOLD" }));
    expect(steps[1]?.state).toBe("current");
    expect(steps[1]?.note).toBe("On hold – waiting to resume.");
  });

  it("overrides the review prompt too, and leaves the other steps' notes alone", () => {
    const steps = stepsFor(makeService({ status: "ON_HOLD", checklists: [check("PRE"), check("POST")] }));
    expect(steps[4]?.state).toBe("current");
    expect(steps[4]?.note).toBe("On hold – waiting to resume.");
    expect(notes(steps).filter((n) => n === "On hold – waiting to resume.")).toHaveLength(1);
  });

  it("does not mention a hold on a service that is not on hold", () => {
    const steps = stepsFor(makeService({ status: "IN_PROGRESS", checklists: [check("PRE")] }));
    expect(notes(steps).some((n) => n?.includes("On hold"))).toBe(false);
  });
});

describe("stepsFor – cancelled", () => {
  it("a cancelled service that never started has no current step", () => {
    const steps = stepsFor(makeService({ status: "CANCELLED", cancelledAt: "2026-12-08T05:00:00.000Z", cancelReason: "CLIENT_CHANGED_MIND" }));
    expect(states(steps)).toEqual(["upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(steps[0]?.note).toBeUndefined();
  });

  it("a service cancelled part-way keeps what was done and has no current step", () => {
    const steps = stepsFor(
      makeService({ status: "CANCELLED", startedAt: "2026-12-09T08:35:00.000Z", checklists: [check("PRE")], cancelledAt: "2026-12-09T09:00:00.000Z" }),
    );
    expect(states(steps)).toEqual(["done", "done", "upcoming", "upcoming", "upcoming", "upcoming"]);
  });
});

describe("stepsFor – rules that hold for every combination", () => {
  const allStatuses: ServiceStatus[] = ["UNASSIGNED", "ASSIGNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"];
  const combinations: ServiceDetail[] = [];
  for (const status of allStatuses) {
    for (const startedAt of [null, "2026-12-09T08:35:00.000Z"]) {
      for (const phases of [[], ["PRE"], ["POST"], ["PRE", "POST"]] as ChecklistPhase[][]) {
        for (const reviewed of [false, true]) {
          combinations.push(makeService({ status, startedAt, checklists: phases.map(check), review: reviewed ? review : null }));
        }
      }
    }
  }

  it("has at most one current step, and every step before it is done", () => {
    for (const service of combinations) {
      const steps = stepsFor(service);
      const current = steps.filter((s) => s.state === "current");
      expect(current.length).toBeLessThanOrEqual(1);
      const first = current[0];
      if (first) {
        expect(steps.slice(0, first.number - 1).every((s) => s.state === "done")).toBe(true);
      }
    }
  });

  it("never has a current step once the service is completed or cancelled", () => {
    for (const service of combinations.filter((s) => s.status === "COMPLETED" || s.status === "CANCELLED")) {
      expect(stepsFor(service).some((s) => s.state === "current")).toBe(false);
    }
  });

  it("has a current step for every open service that is not finished", () => {
    for (const service of combinations.filter((s) => s.status !== "COMPLETED" && s.status !== "CANCELLED")) {
      // "Complete" is only done when the status is COMPLETED, so an open service always has a step to do.
      expect(stepsFor(service).filter((s) => s.state === "current")).toHaveLength(1);
    }
  });

  it("does not change the service it is given", () => {
    const service = makeService({ status: "IN_PROGRESS", checklists: [check("PRE")] });
    const before = JSON.stringify(service);
    stepsFor(service);
    expect(JSON.stringify(service)).toBe(before);
  });
});

describe("words and marks for the states", () => {
  it("names every state in words and gives each a different mark", () => {
    const state: StepState[] = ["done", "current", "upcoming"];
    expect(state.map((s) => STEP_STATE_WORDS[s])).toEqual(["Done", "Current step", "Not yet"]);
    expect(state.map((s) => STEP_MARKS[s])).toEqual(["✓", "●", "○"]);
  });
});

describe("stepAccessibilityLabel", () => {
  it("reads like 'Step 2 of 6: Pre-work check, done'", () => {
    expect(stepAccessibilityLabel({ number: 2, label: "Pre-work check", state: "done" })).toBe("Step 2 of 6: Pre-work check, done");
    expect(STEP_COUNT).toBe(6);
  });
  it("says 'current step' and 'not yet'", () => {
    expect(stepAccessibilityLabel({ number: 3, label: "Do the service", state: "current" })).toBe("Step 3 of 6: Do the service, current step");
    expect(stepAccessibilityLabel({ number: 4, label: "Post-work check", state: "upcoming" })).toBe("Step 4 of 6: Post-work check, not yet");
  });
  it("adds the note after the state, so a screen reader hears it too", () => {
    const [first] = stepsFor(makeService({ status: "ASSIGNED" }));
    expect(first && stepAccessibilityLabel(first)).toBe("Step 1 of 6: Start work, current step. Tap Start work when you arrive.");
  });
});
