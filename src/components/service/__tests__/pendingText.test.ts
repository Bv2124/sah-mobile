import { describe, expect, it } from "vitest";
import { plainReasonLabel, waitingMessage } from "../pendingText";

describe("plainReasonLabel", () => {
  it("drops the '(note required)' hint the API adds to a label", () => {
    expect(plainReasonLabel("Other (note required)")).toBe("Other");
    expect(plainReasonLabel("Other (Note required)  ")).toBe("Other");
  });

  it("leaves other labels alone", () => {
    expect(plainReasonLabel("Schedule conflict")).toBe("Schedule conflict");
    expect(plainReasonLabel("")).toBe("");
  });
});

describe("waitingMessage", () => {
  it("tells the technician who asked to pause that the client has not answered yet, with the reason", () => {
    expect(waitingMessage({ type: "HOLD", reason: "Need medicine from the pharmacy" }, true, "")).toBe(
      "You asked to pause this service. Waiting for the client to answer. Reason: Need medicine from the pharmacy",
    );
  });

  it("does not say 'You' to someone else watching the service", () => {
    expect(waitingMessage({ type: "HOLD", reason: "Rest" }, false, "")).toBe(
      "The technician asked to pause this service. Waiting for the client to answer. Reason: Rest",
    );
  });

  it("copes with a pause request that has no reason text", () => {
    expect(waitingMessage({ type: "HOLD", reason: null }, true, "")).toBe("You asked to pause this service. Waiting for the client to answer.");
  });

  it("says a cancel request is waiting for a coordinator, with the reason in plain words", () => {
    expect(waitingMessage({ type: "CANCEL", reason: null }, true, "Schedule conflict")).toBe(
      "A request to cancel this service is waiting for a coordinator. Reason: Schedule conflict.",
    );
    expect(waitingMessage({ type: "CANCEL", reason: null }, true, "Other (note required)")).toBe(
      "A request to cancel this service is waiting for a coordinator. Reason: Other.",
    );
  });

  it("leaves the reason out of a cancel request while it is not known", () => {
    expect(waitingMessage({ type: "CANCEL", reason: null }, true, "")).toBe("A request to cancel this service is waiting for a coordinator.");
  });

  it("says a co-technician request is waiting for a coordinator, for everyone", () => {
    const line = "A request for a co-technician is waiting for a coordinator.";
    expect(waitingMessage({ type: "CO_TECH", reason: null }, true, "")).toBe(line);
    expect(waitingMessage({ type: "CO_TECH", reason: null }, false, "")).toBe(line);
  });
});
