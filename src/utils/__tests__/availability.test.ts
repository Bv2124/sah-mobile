import { describe, expect, it } from "vitest";
import {
  WEEK_ORDER,
  dayText,
  endFromPicker,
  endToPicker,
  indiaInstant,
  rowsFrom,
  suggestedWeek,
  toWeeklyInput,
  weekSummary,
} from "../availability";

describe("the suggested week", () => {
  it("is Monday to Friday 09:00–18:00, with the weekend off, Monday first", () => {
    const week = suggestedWeek();
    expect(week.map((r) => r.weekday)).toEqual([...WEEK_ORDER]);
    expect(week.filter((r) => r.working).map((r) => r.weekday)).toEqual([1, 2, 3, 4, 5]);
    expect(week[0]).toEqual({ weekday: 1, working: true, startTime: "09:00", endTime: "18:00" });
  });
});

describe("rowsFrom", () => {
  it("suggests a week when none is saved", () => {
    expect(rowsFrom({ weeklySet: false, weekly: [] })).toEqual(suggestedWeek());
  });

  it("shows the saved week, Monday first, keeping each day's hours", () => {
    const weekly = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      isOff: weekday === 0 || weekday === 6,
      startTime: weekday === 3 ? "06:00" : "08:00",
      endTime: weekday === 5 ? "24:00" : "20:00",
    }));
    const rows = rowsFrom({ weeklySet: true, weekly });
    expect(rows.map((r) => r.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(rows[2]).toEqual({ weekday: 3, working: true, startTime: "06:00", endTime: "20:00" });
    expect(rows[4]?.endTime).toBe("24:00");
    expect(rows[5]?.working).toBe(false);
  });

  it("treats a day missing from the saved week as a day off", () => {
    const rows = rowsFrom({ weeklySet: true, weekly: [{ weekday: 1, isOff: false, startTime: "09:00", endTime: "17:00" }] });
    expect(rows.find((r) => r.weekday === 2)?.working).toBe(false);
  });
});

describe("toWeeklyInput", () => {
  it("sends hours for working days only", () => {
    const body = toWeeklyInput(suggestedWeek());
    expect(body.days).toHaveLength(7);
    expect(body.days[0]).toEqual({ weekday: 1, isOff: false, startTime: "09:00", endTime: "18:00" });
    expect(body.days[5]).toEqual({ weekday: 6, isOff: true });
    expect(body.days[6]).toEqual({ weekday: 0, isOff: true });
  });
});

describe("words", () => {
  it("reads a day aloud", () => {
    expect(dayText({ weekday: 1, working: true, startTime: "09:00", endTime: "18:00" })).toBe("Monday: 09:00–18:00");
    expect(dayText({ weekday: 0, working: false, startTime: "09:00", endTime: "18:00" })).toBe("Sunday: day off");
  });

  it("summarises the week", () => {
    expect(weekSummary({ weeklySet: false, weekly: [] })).toMatch(/Any day and time/);
    expect(weekSummary({ weeklySet: true, weekly: [{ weekday: 1, isOff: false, startTime: "09:00", endTime: "17:00" }] })).toBe("1 working day a week.");
    expect(weekSummary({ weeklySet: true, weekly: [] })).toBe("No working days.");
    expect(weekSummary({ weeklySet: true, weekly: suggestedWeek().map((r) => ({ weekday: r.weekday, isOff: !r.working, startTime: r.startTime, endTime: r.endTime })) })).toBe("5 working days a week.");
  });
});

describe("times", () => {
  it("shows the end of the day to the picker as 00:00 and back", () => {
    expect(endToPicker("24:00")).toBe("00:00");
    expect(endToPicker("18:00")).toBe("18:00");
    expect(endFromPicker("00:00")).toBe("24:00");
    expect(endFromPicker("18:00")).toBe("18:00");
  });

  it("sends what was picked as India time", () => {
    expect(indiaInstant("2026-12-10", "09:00")).toBe("2026-12-10T09:00:00+05:30");
    expect(new Date(indiaInstant("2026-12-10", "09:00")).toISOString()).toBe("2026-12-10T03:30:00.000Z");
  });
});
