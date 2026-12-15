import { describe, expect, it } from "vitest";
import { suggestedWeek } from "../availability";
import { dayInfo, monthGrid, monthTitle, shiftMonth, todayYmd, weekdayOf, ymdOf, type CalendarContext } from "../calendar";

const context = (over: Partial<CalendarContext> = {}): CalendarContext => ({
  today: "2026-12-10",
  week: suggestedWeek(),
  timeOff: [],
  holidays: new Map(),
  ...over,
});

describe("month grid", () => {
  it("starts on Monday and pads to whole weeks (December 2026 starts on a Tuesday)", () => {
    const weeks = monthGrid(2026, 11);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.at(-1)?.[3]).toBe("2026-12-31");
    expect(weeks.at(-1)?.slice(4)).toEqual([null, null, null]);
  });

  it("handles a month that starts on Monday and a leap February", () => {
    expect(monthGrid(2026, 5)[0]?.[0]).toBe("2026-06-01"); // 1 June 2026 is a Monday
    expect(monthGrid(2028, 1).flat().filter(Boolean)).toHaveLength(29);
    expect(monthGrid(2026, 1).flat().filter(Boolean)).toHaveLength(28);
  });

  it("works out weekdays, titles and neighbouring months", () => {
    expect(weekdayOf("2026-12-14")).toBe(1);
    expect(weekdayOf("2026-12-13")).toBe(0);
    expect(ymdOf(2026, 0, 5)).toBe("2026-01-05");
    expect(monthTitle(2026, 11)).toBe("December 2026");
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
  });

  it("says today in India time", () => {
    expect(todayYmd(new Date("2026-12-10T19:00:00Z"))).toBe("2026-12-11"); // 00:30 next day in India
    expect(todayYmd(new Date("2026-12-10T10:00:00Z"))).toBe("2026-12-10");
  });
});

describe("dayInfo", () => {
  it("marks days before today as past", () => {
    expect(dayInfo("2026-12-09", context())).toEqual({ kind: "past", mark: "", text: "Past" });
  });

  it("shows working hours on working days and a day off otherwise", () => {
    expect(dayInfo("2026-12-14", context())).toEqual({ kind: "working", mark: "W", text: "Working 09:00–18:00" });
    expect(dayInfo("2026-12-13", context())).toEqual({ kind: "off", mark: "O", text: "Day off (Sunday)" });
  });

  it("is free any time when no week is saved", () => {
    expect(dayInfo("2026-12-14", context({ week: null }))).toMatchObject({ kind: "open", mark: "" });
  });

  it("a holiday beats everything else", () => {
    const holidays = new Map([["2026-12-14", "Founders' day"]]);
    const timeOff = [{ startAt: "2026-12-13T18:30:00.000Z", endAt: "2026-12-14T18:30:00.000Z" }];
    expect(dayInfo("2026-12-14", context({ holidays, timeOff }))).toEqual({ kind: "holiday", mark: "H", text: "Holiday: Founders' day" });
  });

  it("tells all-day time off from part of a day (India days)", () => {
    // The whole of 14 Dec in India is 2026-12-13T18:30Z to 2026-12-14T18:30Z.
    const whole = [{ startAt: "2026-12-13T18:30:00.000Z", endAt: "2026-12-14T18:30:00.000Z" }];
    expect(dayInfo("2026-12-14", context({ timeOff: whole }))).toMatchObject({ kind: "timeOff", mark: "T" });
    const part = [{ startAt: "2026-12-14T04:30:00.000Z", endAt: "2026-12-14T06:30:00.000Z" }]; // 10:00–12:00
    expect(dayInfo("2026-12-14", context({ timeOff: part }))).toMatchObject({ kind: "partTimeOff", mark: "t" });
    expect(dayInfo("2026-12-15", context({ timeOff: part }))).toMatchObject({ kind: "working" });
  });

  it("time off that runs over several days covers the days between", () => {
    const span = [{ startAt: "2026-12-14T04:30:00.000Z", endAt: "2026-12-17T04:30:00.000Z" }];
    expect(dayInfo("2026-12-15", context({ timeOff: span }))).toMatchObject({ kind: "timeOff" });
    expect(dayInfo("2026-12-14", context({ timeOff: span }))).toMatchObject({ kind: "partTimeOff" });
    expect(dayInfo("2026-12-17", context({ timeOff: span }))).toMatchObject({ kind: "partTimeOff" });
    expect(dayInfo("2026-12-18", context({ timeOff: span }))).toMatchObject({ kind: "working" });
  });

  it("today is not past", () => {
    expect(dayInfo("2026-12-10", context()).kind).toBe("working");
  });
});
