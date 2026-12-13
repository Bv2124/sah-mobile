import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/errors";
import {
  EMPTY_REQUEST_VALUES,
  HOLD_REASON_MAX,
  REQUEST_NOTE_MAX,
  cancelInput,
  coTechInput,
  hasFieldErrors,
  holdInput,
  requestErrors,
  validateRequest,
  withoutErrors,
  type RequestValues,
} from "../requestForm";

const reasons = [
  { value: "SCHEDULE_CONFLICT", noteRequired: false },
  { value: "OTHER", noteRequired: true },
];

const values = (patch: Partial<RequestValues>): RequestValues => ({ ...EMPTY_REQUEST_VALUES, ...patch });

describe("limits", () => {
  it("match what the API accepts", () => {
    expect(HOLD_REASON_MAX).toBe(300);
    expect(REQUEST_NOTE_MAX).toBe(500);
  });
});

describe("validateRequest checks only for empty required inputs", () => {
  it("hold: needs a reason, and spaces alone are not a reason", () => {
    expect(validateRequest("hold", values({}), reasons)).toEqual({ reason: "Please tell your client why you need to pause." });
    expect(validateRequest("hold", values({ reason: "   " }), reasons).reason).toBeDefined();
    expect(validateRequest("hold", values({ reason: "Need medicine from the pharmacy" }), reasons)).toEqual({});
  });

  it("hold: leaves a very short reason for the API to answer (the length rule is the API's)", () => {
    expect(validateRequest("hold", values({ reason: "ab" }), reasons)).toEqual({});
  });

  it("cancel: needs a reason", () => {
    expect(validateRequest("cancel", values({}), reasons)).toEqual({ cancelReason: "Please choose a reason." });
  });

  it("cancel: a note is optional for most reasons", () => {
    expect(validateRequest("cancel", values({ cancelReason: "SCHEDULE_CONFLICT" }), reasons)).toEqual({});
  });

  it("cancel: a note is required when the reason says so", () => {
    expect(validateRequest("cancel", values({ cancelReason: "OTHER" }), reasons)).toEqual({ note: "Please add a short note for this reason." });
    expect(validateRequest("cancel", values({ cancelReason: "OTHER", note: "  " }), reasons).note).toBeDefined();
    expect(validateRequest("cancel", values({ cancelReason: "OTHER", note: "Family emergency" }), reasons)).toEqual({});
  });

  it("cancel: does not ask for a note while the reasons are not loaded or the reason is unknown", () => {
    expect(validateRequest("cancel", values({ cancelReason: "OTHER" }), [])).toEqual({});
  });

  it("co-technician: nothing is required", () => {
    expect(validateRequest("co-tech", values({}), reasons)).toEqual({});
  });

  it("ignores inputs that belong to another kind", () => {
    expect(validateRequest("co-tech", values({ cancelReason: "OTHER" }), reasons)).toEqual({});
    expect(validateRequest("hold", values({ reason: "x", cancelReason: "OTHER" }), reasons)).toEqual({});
  });
});

describe("what is sent to the API", () => {
  it("hold: the trimmed reason", () => {
    expect(holdInput(values({ reason: "  Need to rest  " }))).toEqual({ reason: "Need to rest" });
  });

  it("cancel: the reason, and the note only when there is one", () => {
    expect(cancelInput(values({ cancelReason: "SCHEDULE_CONFLICT" }))).toEqual({ cancelReason: "SCHEDULE_CONFLICT" });
    expect(cancelInput(values({ cancelReason: "SCHEDULE_CONFLICT", note: "   " }))).toEqual({ cancelReason: "SCHEDULE_CONFLICT" });
    expect(cancelInput(values({ cancelReason: "OTHER", note: " Family emergency " }))).toEqual({ cancelReason: "OTHER", note: "Family emergency" });
  });

  it("co-technician: an empty body, or the trimmed note", () => {
    expect(coTechInput(values({}))).toEqual({});
    expect(coTechInput(values({ note: "  " }))).toEqual({});
    expect(coTechInput(values({ note: " Heavy lifting needed " }))).toEqual({ note: "Heavy lifting needed" });
  });
});

describe("field errors", () => {
  it("knows whether there are any", () => {
    expect(hasFieldErrors({})).toBe(false);
    expect(hasFieldErrors({ reason: undefined })).toBe(false);
    expect(hasFieldErrors({ note: "Please add a short note for this reason." })).toBe(true);
  });

  it("clears only the fields asked for, without changing the original", () => {
    const errors = { cancelReason: "Please choose a reason.", note: "Please add a short note for this reason." };
    expect(withoutErrors(errors, "note")).toEqual({ cancelReason: "Please choose a reason." });
    expect(withoutErrors(errors, "cancelReason", "note")).toEqual({});
    expect(errors.note).toBeDefined();
  });
});

describe("requestErrors shows the API's own words", () => {
  const validation = (fields: Record<string, string>) => new ApiError("VALIDATION_ERROR", "Please check the highlighted details.", fields, 400);

  it("puts a hold reason message next to the reason, and the general message above the button", () => {
    const failure = requestErrors("hold", validation({ reason: "Please give a short reason (at least 3 characters)." }));
    expect(failure.fieldErrors).toEqual({ reason: "Please give a short reason (at least 3 characters)." });
    expect(failure.message).toBe("Please check the highlighted details.");
  });

  it("puts cancel messages next to the reason and the note", () => {
    const failure = requestErrors("cancel", validation({ cancelReason: "Choose a reason.", note: "Please add a short note when the reason is Other." }));
    expect(failure.fieldErrors).toEqual({ cancelReason: "Choose a reason.", note: "Please add a short note when the reason is Other." });
  });

  it("puts a co-technician note message next to the note", () => {
    const failure = requestErrors("co-tech", validation({ note: "Use 500 characters or fewer." }));
    expect(failure.fieldErrors).toEqual({ note: "Use 500 characters or fewer." });
  });

  it("ignores field messages for fields this kind does not have, and keeps the general message", () => {
    const failure = requestErrors("co-tech", validation({ reason: "not here", clientActionId: "Invalid id" }));
    expect(failure.fieldErrors).toEqual({});
    expect(failure.message).toBe("Please check the highlighted details.");
  });

  it("shows an error with no fields only as the general message", () => {
    const failure = requestErrors("hold", new ApiError("REQUEST_PENDING", "A pause request is already waiting for an answer.", undefined, 409));
    expect(failure).toEqual({ fieldErrors: {}, message: "A pause request is already waiting for an answer." });
  });

  it("does not repeat a message that is already next to a field", () => {
    const failure = requestErrors("hold", new ApiError("VALIDATION_ERROR", "Use 300 characters or fewer.", { reason: "Use 300 characters or fewer." }, 400));
    expect(failure).toEqual({ fieldErrors: { reason: "Use 300 characters or fewer." }, message: null });
  });

  it("falls back to a friendly message for errors that are not from the API", () => {
    expect(requestErrors("hold", new Error("boom"))).toEqual({ fieldErrors: {}, message: "Something went wrong. Please try again." });
  });
});
