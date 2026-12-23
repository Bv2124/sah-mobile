import { describe, expect, it } from "vitest";
import type { ServiceStatus } from "@/types/api";
import { HIDDEN_AFTER_VISIT, canOfferCall, canOfferMap, isClosed, isHiddenText, looksDialable } from "../closedService";

const OPEN: ServiceStatus[] = ["UNASSIGNED", "ASSIGNED", "IN_PROGRESS", "ON_HOLD"];

describe("isHiddenText", () => {
  it("recognises the API's placeholder", () => {
    expect(isHiddenText(HIDDEN_AFTER_VISIT)).toBe(true);
    expect(isHiddenText("  hidden after the visit ")).toBe(true);
    expect(isHiddenText("+91 98765 43210")).toBe(false);
    expect(isHiddenText("Please call before arriving")).toBe(false);
    expect(isHiddenText(null)).toBe(false);
  });
});

describe("looksDialable", () => {
  it("accepts real numbers and refuses the placeholder, empty and digit-less text", () => {
    expect(looksDialable("+91 98765 43210")).toBe(true);
    expect(looksDialable("(044) 2345-6789")).toBe(true);
    expect(looksDialable(HIDDEN_AFTER_VISIT)).toBe(false);
    expect(looksDialable("")).toBe(false);
    expect(looksDialable(undefined)).toBe(false);
    expect(looksDialable("n/a")).toBe(false);
  });
});

describe("what a service offers once it is over", () => {
  it("offers Call and Open map while the service is open", () => {
    for (const status of OPEN) {
      expect(isClosed(status)).toBe(false);
      expect(canOfferCall(status, "+91 98765 43210")).toBe(true);
      expect(canOfferMap(status)).toBe(true);
    }
  });
  it("hides Call and Open map for a completed or cancelled service, even with a real number", () => {
    for (const status of ["COMPLETED", "CANCELLED"] as const) {
      expect(isClosed(status)).toBe(true);
      expect(canOfferCall(status, "+91 98765 43210")).toBe(false);
      expect(canOfferMap(status)).toBe(false);
    }
  });
  it("never offers to dial the placeholder", () => {
    expect(canOfferCall("ASSIGNED", HIDDEN_AFTER_VISIT)).toBe(false);
  });
});
