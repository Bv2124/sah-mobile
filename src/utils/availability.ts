// Pure helpers for the availability screen: the week as editable rows, and what is sent to the API.
import type { Availability, AvailabilityDay, WeeklyInput } from "@/types/api";

/** Monday first, as people read a week. The API numbers days 0 = Sunday … 6 = Saturday. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export interface WeekRow {
  weekday: number;
  working: boolean;
  startTime: string;
  endTime: string;
}

/** What a person sees before they have set anything: Monday to Friday, 09:00–18:00. They change it, then save. */
export function suggestedWeek(): WeekRow[] {
  return WEEK_ORDER.map((weekday) => ({ weekday, working: weekday >= 1 && weekday <= 5, startTime: "09:00", endTime: "18:00" }));
}

/** The saved week as rows (Monday first); the suggestion when none was saved. */
export function rowsFrom(availability: Pick<Availability, "weeklySet" | "weekly">): WeekRow[] {
  if (!availability.weeklySet) return suggestedWeek();
  const byDay = new Map<number, AvailabilityDay>(availability.weekly.map((d) => [d.weekday, d]));
  return WEEK_ORDER.map((weekday) => {
    const day = byDay.get(weekday);
    return { weekday, working: day ? !day.isOff : false, startTime: day?.startTime ?? "09:00", endTime: day?.endTime ?? "18:00" };
  });
}

/** The body of PUT /availability/me/weekly. Days off carry no hours. */
export function toWeeklyInput(rows: readonly WeekRow[]): WeeklyInput {
  return {
    days: rows.map((row) =>
      row.working ? { weekday: row.weekday, isOff: false, startTime: row.startTime, endTime: row.endTime } : { weekday: row.weekday, isOff: true },
    ),
  };
}

/** A day in words for screen readers and the list: "Monday: 09:00–18:00" / "Sunday: day off". */
export function dayText(row: WeekRow): string {
  return `${WEEKDAY_NAMES[row.weekday]}: ${row.working ? `${row.startTime}–${row.endTime}` : "day off"}`;
}

// The time picker works with real clock times, so the end of the day ("24:00") is shown to it as 00:00 and back.
export const endToPicker = (hm: string): string => (hm === "24:00" ? "00:00" : hm);
export const endFromPicker = (hm: string): string => (hm === "00:00" ? "24:00" : hm);

/** A day and time typed as India time ("2026-12-10", "09:00") as the instant the API expects. */
export function indiaInstant(ymd: string, hm: string): string {
  return `${ymd}T${endToPicker(hm)}:00+05:30`;
}

/** A short line for a saved week: "Mon–Fri 09:00–18:00" style, or "Any time (no limits set)". */
export function weekSummary(availability: Pick<Availability, "weeklySet" | "weekly">): string {
  if (!availability.weeklySet) return "Any day and time (you haven't set your hours).";
  const open = rowsFrom(availability).filter((row) => row.working);
  if (open.length === 0) return "No working days.";
  return `${open.length} working ${open.length === 1 ? "day" : "days"} a week.`;
}
