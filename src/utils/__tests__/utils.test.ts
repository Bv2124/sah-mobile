import { describe, expect, it } from "vitest";
import { labelOf } from "../meta";
import { formatRupees } from "../money";
import { dayHeading, earliestPickableDay, endOfDayInKolkata, formatDateTime, formatRange, formatYmd, fromYmdHm, toHm, toYmd, todayYmd, tomorrowYmd } from "../time";

describe("formatRupees", () => {
  it("shows rupees with two decimals and thousands separators", () => {
    expect(formatRupees(123400)).toBe("₹1,234.00");
    expect(formatRupees(50000)).toBe("₹500.00");
    expect(formatRupees(5)).toBe("₹0.05");
    expect(formatRupees(0)).toBe("₹0.00");
    expect(formatRupees(123456789)).toBe("₹12,34,567.89");
    expect(formatRupees(10000000)).toBe("₹1,00,000.00");
    expect(formatRupees(12345678900)).toBe("₹12,34,56,789.00");
  });
  it("handles negative amounts", () => {
    expect(formatRupees(-2550)).toBe("-₹25.50");
  });
});

describe("times are shown in Asia/Kolkata whatever the phone's time zone is", () => {
  it("formats a same-day range like Tue 9 Dec, 14:00–16:00", () => {
    // 14:00 IST = 08:30 UTC
    expect(formatRange("2026-12-09T08:30:00.000Z", "2026-12-09T10:30:00.000Z")).toBe("Wed 9 Dec, 14:00–16:00");
  });
  it("formats a range that passes midnight with both days", () => {
    // 22:00 IST on 9 Dec to 02:00 IST on 10 Dec
    expect(formatRange("2026-12-09T16:30:00.000Z", "2026-12-09T20:30:00.000Z")).toBe("Wed 9 Dec, 22:00 – Thu 10 Dec, 02:00");
  });
  it("uses the Kolkata date, not the UTC date, near midnight", () => {
    // 00:30 IST on 10 Dec is still 9 Dec in UTC
    expect(formatDateTime("2026-12-09T19:00:00.000Z")).toBe("Thu 10 Dec, 00:30");
  });
});

describe("date and time picker helpers read the picked wall-clock numbers", () => {
  it("round-trips a date and time regardless of the phone's time zone", () => {
    const d = fromYmdHm("2026-12-09", "14:05");
    expect(toYmd(d)).toBe("2026-12-09");
    expect(toHm(d)).toBe("14:05");
  });
  it("pads single digits", () => {
    const d = fromYmdHm("2026-01-02", "06:07");
    expect(toYmd(d)).toBe("2026-01-02");
    expect(toHm(d)).toBe("06:07");
  });
  it("formats a date for the field", () => {
    expect(formatYmd("2026-12-09")).toBe("Wed 9 Dec 2026");
  });
});

describe("the Today list window and day headings (Asia/Kolkata)", () => {
  // 23:00 UTC on 9 Dec is already 04:30 on 10 Dec in Kolkata.
  const lateNight = new Date("2026-12-09T23:00:00.000Z");
  it("ends the window at the last moment of the day, 7 days from Kolkata's today", () => {
    expect(endOfDayInKolkata(7, lateNight)).toBe("2026-12-17T18:29:59.999Z"); // 23:59:59.999 IST on 17 Dec
    expect(endOfDayInKolkata(0, lateNight)).toBe("2026-12-10T18:29:59.999Z");
  });
  it("names today and tomorrow, then shows the date", () => {
    const now = new Date("2026-12-09T05:00:00.000Z"); // 10:30 on 9 Dec in Kolkata
    expect(dayHeading("2026-12-09T08:30:00.000Z", now)).toBe("Today, Wed 9 Dec");
    expect(dayHeading("2026-12-10T08:30:00.000Z", now)).toBe("Tomorrow, Thu 10 Dec");
    expect(dayHeading("2026-12-11T08:30:00.000Z", now)).toBe("Fri 11 Dec");
  });
  it("uses the Kolkata date near midnight", () => {
    const now = new Date("2026-12-09T05:00:00.000Z");
    // 19:00 UTC on 9 Dec is 00:30 on 10 Dec in Kolkata, so it is "tomorrow"
    expect(dayHeading("2026-12-09T19:00:00.000Z", now)).toBe("Tomorrow, Thu 10 Dec");
  });
});

describe("labelOf", () => {
  const options = [
    { value: "HOUSEHOLD", label: "Household activities" },
    { value: "OTHER", label: "Other" },
  ];
  it("finds the label, or falls back to the code in words while /meta is loading", () => {
    expect(labelOf(options, "HOUSEHOLD")).toBe("Household activities");
    expect(labelOf(undefined, "HOUSEHOLD")).toBe("Household");
    expect(labelOf(options, "UNKNOWN")).toBe("Unknown");
    expect(labelOf(undefined, "ELDER_CARE")).toBe("Elder care");
    expect(labelOf(options, null)).toBe("");
  });
});

describe("today and tomorrow are Asia/Kolkata dates, not the phone's", () => {
  // 20:00 UTC on 9 Dec is 15:00 on 9 Dec in New York (the test phone's zone) but 01:30 on 10 Dec in Kolkata.
  const now = new Date("2026-12-09T20:00:00.000Z");

  it("takes today and tomorrow from Kolkata's calendar", () => {
    expect(todayYmd(now)).toBe("2026-12-10");
    expect(tomorrowYmd(now)).toBe("2026-12-11");
  });

  it("agrees with the phone's date when they are the same day", () => {
    const noon = new Date("2026-12-09T06:30:00.000Z"); // 12:00 in Kolkata, 01:30 in New York
    expect(todayYmd(noon)).toBe("2026-12-09");
    expect(tomorrowYmd(noon)).toBe("2026-12-10");
  });

  it("rolls over month and year ends", () => {
    expect(tomorrowYmd(new Date("2026-12-31T10:00:00.000Z"))).toBe("2027-01-01");
  });

  it("the earliest day a picker allows is Kolkata's today", () => {
    const day = earliestPickableDay(now);
    expect(toYmd(day)).toBe("2026-12-10");
    expect(toHm(day)).toBe("00:00");
  });
});
