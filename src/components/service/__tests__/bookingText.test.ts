import { describe, expect, it } from "vitest";
import { overnightMinutesText } from "../bookingText";

describe("overnightMinutesText", () => {
  it("says how much of the visit is at the overnight price", () => {
    expect(overnightMinutesText(30)).toBe("30 minutes of this visit are at the overnight price.");
    expect(overnightMinutesText(90)).toBe("1 hour 30 minutes of this visit are at the overnight price.");
    expect(overnightMinutesText(60)).toBe("1 hour of this visit is at the overnight price.");
  });

  it("says nothing when no minutes are overnight or the API sent none", () => {
    expect(overnightMinutesText(0)).toBeNull();
    expect(overnightMinutesText(undefined)).toBeNull();
    expect(overnightMinutesText(Number.NaN)).toBeNull();
  });
});
